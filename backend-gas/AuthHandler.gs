function handleAuth(params) {
  initializeSheets()

  var idToken = params.idToken || ''
  if (!idToken) {
    return { status: 'error', message: 'Token Google wajib diisi' }
  }

  var verify = verifyGoogleTokenStrict_(idToken)
  if (!verify.valid) {
    console.error('SPMB login gagal verifikasi token (email=' + String(params.email || '').toLowerCase() + '): ' + (verify.error || ''))
    return { status: 'error', message: 'Token Google tidak valid: ' + (verify.error || '') }
  }
  if (!verify.payload.email) {
    return { status: 'error', message: 'Token Google tidak valid: email tidak ditemukan' }
  }

  var email = verify.payload.email.toLowerCase().trim()
  var authLimit = checkRateLimit_(email, 'auth', 30, 600)
  if (!authLimit.allowed) {
    return { status: 'error', code: 'RATE_LIMITED', scope: 'auth', retryAfterSec: authLimit.retryAfterSec, message: 'Terlalu banyak percobaan login, silakan coba lagi dalam ' + authLimit.retryAfterSec + ' detik' }
  }

  var nama = verify.payload.name || ''
  var fotoUrl = verify.payload.picture || ''

  var role = resolveRole_(email)
  var sessionToken = createSession_(email, role)
  resetRateLimit_(email, 'auth')

  var configs = getAllRows('Sistem_Config')
  var tahunAjaran = getConfigValue(configs, 'TAHUN_AJARAN_AKTIF', '2026/2027')

  var user
  if (role === 'siswa') {
    var existing = findRowByKey('Siswa', 'email', email)
    user = {
      email: email,
      nama: (existing && existing.nama_lengkap) || nama || email,
      fotoUrl: (existing && existing.foto_profil_url) || fotoUrl || ''
    }
  } else if (role === 'new') {
    user = { email: email, nama: nama || email, fotoUrl: fotoUrl || '' }
  } else {
    var adminData = findRowByKey('Admin', 'email', email)
    if (!adminData) adminData = findRowByKey('Guru', 'email', email)
    user = {
      email: email,
      nama: (adminData && adminData.nama) || nama || 'Pengguna',
      fotoUrl: fotoUrl || '',
      no_telp: (adminData && adminData.no_telp) || '',
      asal_sekolah: (role === 'guru_smp' && adminData && adminData.asal_sekolah) || ''
    }
  }

  return {
    status: 'ok',
    role: role,
    user: user,
    sessionToken: sessionToken,
    tahunAjaran: tahunAjaran,
    serverBuild: SERVER_BUILD_TAG
  }
}

function verifyGoogleToken_(token) {
  // Try as OAuth2 access token first (from initTokenClient flow)
  var payload = fetchTokenInfo_('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(token))
  if (payload && payload.email && !isTokenError_(payload)) {
    return { valid: true, payload: payload }
  }

  // Fallback: try as Google ID token (JWT)
  payload = fetchTokenInfo_('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token))
  if (payload && payload.email && !isTokenError_(payload)) {
    return { valid: true, payload: payload }
  }

  var err = (payload && (payload.error || payload.error_description)) || 'Token tidak valid'
  return { valid: false, error: err }
}

function fetchTokenInfo_(url) {
  try {
    var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true })
    var body = response.getContentText()
    if (!body) return null
    var payload = JSON.parse(body)
    if (typeof payload === 'string') payload = JSON.parse(payload)
    return payload
  } catch (e) {
    return null
  }
}

function isTokenError_(payload) {
  return !!(payload.error || payload.error_description)
}

var REGISTER_BUILD_TAG = 'v45-guru-sheet'
var SERVER_BUILD_TAG = 'spmb-2026-09-17'

function handleRegister(params) {
  initializeSheets()

  var idToken = params.idToken || ''
  if (!idToken) {
    return { status: 'error', message: 'Token Google wajib diisi' }
  }

  var verify = verifyGoogleTokenStrict_(idToken)
  if (!verify.valid) {
    return { status: 'error', message: 'Token Google tidak valid: ' + (verify.error || '') }
  }
  if (!verify.payload.email) {
    return { status: 'error', message: 'Token Google tidak valid: email tidak ditemukan' }
  }

  var tokenEmail = verify.payload.email.toLowerCase().trim()
  var email = (params.email || '').toLowerCase().trim()
  if (!email) return { status: 'error', message: 'Email wajib diisi' }
  if (email !== tokenEmail) {
    return { status: 'error', message: 'Email tidak sesuai dengan akun Google Anda' }
  }

  var registerLimit = checkRateLimit_(email, 'register', 10, 3600)
  if (!registerLimit.allowed) {
    return { status: 'error', code: 'RATE_LIMITED', scope: 'register', retryAfterSec: registerLimit.retryAfterSec, message: 'Terlalu banyak percobaan pendaftaran, silakan coba lagi dalam ' + registerLimit.retryAfterSec + ' detik' }
  }

  var nama = (params.nama || verify.payload.name || '').trim()
  if (!nama) return { status: 'error', message: 'Nama wajib diisi' }

  var lock = LockService.getScriptLock()
  var locked = false
  try {
    locked = lock.tryLock(10000)
  } catch (e) {
    locked = false
  }
  if (!locked) {
    return { status: 'error', message: 'Sistem sedang sibuk, silakan coba lagi' }
  }

  var existing = findRowByKey('Siswa', 'email', email)
  if (existing) {
    lock.releaseLock()
    return { status: 'error', message: 'Email sudah terdaftar', buildTag: REGISTER_BUILD_TAG }
  }

  // Pendaftaran mandiri Guru SMP/MTs -> sheet Guru (whitelist role tunggal).
  if (params.registerAs === 'guru_smp') {
    if (findRowByKey('Admin', 'email', email) || findRowByKey('Guru', 'email', email)) {
      lock.releaseLock()
      return { status: 'error', message: 'Email sudah terdaftar', buildTag: REGISTER_BUILD_TAG }
    }

    addRow('Guru', {
      email: email,
      nama: nama,
      role: 'guru_smp',
      no_telp: normalizePhone_(params.no_telp),
      created_at: getWIBTime(),
      asal_sekolah: (params.asal_sekolah || '').trim()
    })

    var tersimpan = findRowByKey('Guru', 'email', email)
    if (!tersimpan) {
      console.error('SPMB register guru GAGAL verifikasi baca-kembali (' + REGISTER_BUILD_TAG + '): ' + email)
    } else {
      console.log('SPMB register guru OK (' + REGISTER_BUILD_TAG + '): ' + email + ' -> sheet Guru baris ' + tersimpan._rowIndex)
    }

    lock.releaseLock()

    var guruSession = createSession_(email, 'guru_smp')
    resetRateLimit_(email, 'register')
    return {
      status: 'ok',
      role: 'guru_smp',
      user: { email: email, nama: nama, fotoUrl: '' },
      sessionToken: guruSession,
      buildTag: REGISTER_BUILD_TAG,
      serverBuild: SERVER_BUILD_TAG
    }
  }

  var fotoUrl = params.fotoUrl || ''
  var referralNama = (params.referral_nama || '').trim()
  var referralKategori = (params.referral_kategori || '').trim()

  var configs = getAllRows('Sistem_Config')
  var tahunAjaran = getConfigValue(configs, 'TAHUN_AJARAN_AKTIF', '2026/2027')

  var gelombangList = getAllRows('Pengaturan_Gelombang')
  var gelombangAktif = ''
  for (var i = 0; i < gelombangList.length; i++) {
    if (gelombangList[i].status === 'Aktif') {
      gelombangAktif = gelombangList[i].gelombang
      break
    }
  }

  var idPendaftaran = generateId(tahunAjaran, gelombangAktif)

  var now = new Date()
  var data = {
    id_pendaftaran: idPendaftaran,
    email: email,
    nama_lengkap: nama,
    foto_profil_url: fotoUrl,
    referral_nama: referralNama,
    referral_kategori: referralKategori,
    gelombang: gelombangAktif,
    tahun_ajaran: tahunAjaran,
    status_pendaftaran: 'Draft',
    waktu_daftar: getWIBTime(),
    created_at: getWIBTime(),
    updated_at: getWIBTime()
  }

  addRow('Siswa', data)

  lock.releaseLock()

  var sessionToken = createSession_(email, 'siswa')
  resetRateLimit_(email, 'register')

  return {
    status: 'ok',
    role: 'siswa',
    user: { email: email, nama: nama, fotoUrl: fotoUrl },
    sessionToken: sessionToken,
    idPendaftaran: idPendaftaran,
    buildTag: REGISTER_BUILD_TAG,
    serverBuild: SERVER_BUILD_TAG
  }
}

function generateId(tahunAjaran, gelombang) {
  var tahun = tahunAjaran.split('/')[0].slice(-2) + tahunAjaran.split('/')[1].slice(-2)
  var gel = 'XX'
  if (gelombang) {
    var parts = gelombang.split(' ')
    if (parts.length > 1) gel = 'G' + parts[1]
  }

  // Nomor urut: lanjut lintas gelombang dalam tahun ajaran yang sama.
  // Scan pakai prefix tahun saja (agar nomor terakhir terus berlanjut),
  // tapi ID yang dikeluarkan tetap memakai kode gelombang aktif.
  // Pendekatan ini tetap aman meski ada data yang dihapus (tidak akan menghasilkan nomor duplikat).
  var idPrefix = 'SPMB-' + tahun + '-' + gel + '-'
  var scanPrefix = 'SPMB-' + tahun + '-'
  var allSiswa = getAllRows('Siswa')
  var maxNomor = 0
  for (var i = 0; i < allSiswa.length; i++) {
    var id = String(allSiswa[i].id_pendaftaran || '')
    if (id.indexOf(scanPrefix) !== 0) continue
    var parts = id.split('-')
    var nomorStr = parts.length > 3 ? parts[parts.length - 1] : ''
    if (!/^\d+$/.test(nomorStr)) continue
    var nomor = parseInt(nomorStr, 10)
    if (nomor > maxNomor) maxNomor = nomor
  }
  var nomorUrut = String(maxNomor + 1).padStart(3, '0')

  return idPrefix + nomorUrut
}
