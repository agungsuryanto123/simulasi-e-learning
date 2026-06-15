/* =====================================================================
   KONFIGURASI UJIAN
   ===================================================================== */
const EXAM_DURATION = 7 * 60;     // total waktu ujian (detik) -> 7 menit
const IDLE_THRESHOLD = 25;        // batas idle/AFK (detik) sebelum dianggap AFK
const MAX_TAB_VIOLATIONS = 2;     // batas maksimal pindah tab sebelum ujian dikunci

// =====================================================================
// DATA SOAL (silakan diganti sesuai kebutuhan)
// =====================================================================
const QUESTIONS = [
  {
    text: "Hewan apa yang dijuluki 'raja hutan'?",
    options: [
      "Gajah",
      "Singa",
      "Harimau",
      "Beruang"
    ],
    correct: 1
  },
  {
    text: "Berapa jumlah sisi pada bangun datar segi enam (hexagon)?",
    options: [
      "5",
      "6",
      "7",
      "8"
    ],
    correct: 1
  },
  {
    text: "Bahasa pemrograman apa yang biasa digunakan untuk membuat halaman web menjadi interaktif?",
    options: [
      "HTML",
      "CSS",
      "JavaScript",
      "SQL"
    ],
    correct: 2
  },
  {
    text: "Samudra terluas di dunia adalah?",
    options: [
      "Samudra Atlantik",
      "Samudra Hindia",
      "Samudra Arktik",
      "Samudra Pasifik"
    ],
    correct: 3
  },
  {
    text: "1 jam sama dengan berapa menit?",
    options: [
      "30 menit",
      "45 menit",
      "60 menit",
      "90 menit"
    ],
    correct: 2
  }
];

/* =====================================================================
   STATE APLIKASI
   ===================================================================== */
const state = {
  name: '',
  nim: '',
  currentQuestion: 0,
  answers: new Array(QUESTIONS.length).fill(null),
  timeLeft: EXAM_DURATION,
  timerInterval: null,

  isPaused: false,
  lastActivity: Date.now(),
  afkTotalSeconds: 0,
  isCurrentlyAfk: false,
  afkStartTime: null,

  tabViolations: 0,
  isLocked: false,

  examLog: []
};

/* =====================================================================
   REFERENSI ELEMENT
   ===================================================================== */
const startScreen   = document.getElementById('startScreen');
const examScreen    = document.getElementById('examScreen');
const resultScreen  = document.getElementById('resultScreen');

const nameInput = document.getElementById('nameInput');
const nimInput  = document.getElementById('nimInput');
const startBtn  = document.getElementById('startBtn');

const dotsContainer = document.getElementById('dotsContainer');
const timerDisplay  = document.getElementById('timerDisplay');
const questionText  = document.getElementById('questionText');
const optionsContainer = document.getElementById('optionsContainer');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');

const presenceBadge = document.getElementById('presenceBadge');
const presenceText  = document.getElementById('presenceText');

const tabWarningOverlay = document.getElementById('tabWarningOverlay');
const tabWarningText    = document.getElementById('tabWarningText');
const tabWarningClose   = document.getElementById('tabWarningClose');

const lockOverlay      = document.getElementById('lockOverlay');
const lockOverlayClose = document.getElementById('lockOverlayClose');

const scoreNum       = document.getElementById('scoreNum');
const tabSwitchCount = document.getElementById('tabSwitchCount');
const afkTotalTime   = document.getElementById('afkTotalTime');
const logList        = document.getElementById('logList');
const restartBtn     = document.getElementById('restartBtn');

/* =====================================================================
   UTIL: mencatat log perilaku dengan timestamp
   ===================================================================== */
function logEvent(message){
  const now = new Date();
  const time = now.toLocaleTimeString('id-ID', { hour12:false });
  state.examLog.push({ time, message });
  console.log(`[LOG ${time}] ${message}`);
}

/* =====================================================================
   MULAI UJIAN
   ===================================================================== */
startBtn.addEventListener('click', () => {
  state.name = nameInput.value.trim() || 'Anonim';
  state.nim  = nimInput.value.trim() || '-';

  startScreen.classList.add('hidden');
  examScreen.classList.remove('hidden');
  presenceBadge.classList.remove('hidden');

  logEvent(`Ujian dimulai oleh ${state.name} (${state.nim})`);

  buildDots();
  renderQuestion();
  startTimer();
  startIdleDetector();
  startTabMonitor();
});

/* =====================================================================
   RENDER PROGRES (DOTS) & SOAL
   ===================================================================== */
function buildDots(){
  dotsContainer.innerHTML = '';
  QUESTIONS.forEach((_, idx) => {
    const dot = document.createElement('div');
    dot.className = 'dot';
    dot.dataset.index = idx;
    dotsContainer.appendChild(dot);
  });
}

function updateDots(){
  const dots = dotsContainer.querySelectorAll('.dot');
  dots.forEach((dot, idx) => {
    dot.classList.remove('active', 'done');
    if(idx === state.currentQuestion) dot.classList.add('active');
    else if(state.answers[idx] !== null) dot.classList.add('done');
  });
}

function renderQuestion(){
  const q = QUESTIONS[state.currentQuestion];
  questionText.textContent = `${state.currentQuestion + 1}. ${q.text}`;

  updateDots();

  optionsContainer.innerHTML = '';
  const letters = ['A','B','C','D','E'];

  q.options.forEach((optText, idx) => {
    const optEl = document.createElement('div');
    optEl.className = 'option';
    if(state.answers[state.currentQuestion] === idx){
      optEl.classList.add('selected');
    }
    optEl.innerHTML = `<span class="option-letter">${letters[idx]}</span><span>${optText}</span>`;
    optEl.addEventListener('click', () => selectAnswer(idx));
    optionsContainer.appendChild(optEl);
  });

  prevBtn.classList.toggle('hidden', state.currentQuestion === 0);
  nextBtn.textContent = (state.currentQuestion === QUESTIONS.length - 1) ? 'Selesai' : 'Selanjutnya →';
}

function selectAnswer(idx){
  state.answers[state.currentQuestion] = idx;
  renderQuestion();
}

prevBtn.addEventListener('click', () => {
  if(state.currentQuestion > 0){
    state.currentQuestion--;
    renderQuestion();
  }
});

nextBtn.addEventListener('click', () => {
  if(state.currentQuestion < QUESTIONS.length - 1){
    state.currentQuestion++;
    renderQuestion();
  } else {
    finishExam('Ujian diselesaikan oleh pengguna.');
  }
});

/* =====================================================================
   FITUR 1: TAB VISIBILITY MONITOR (Anti-Cheating)
   ===================================================================== */
function startTabMonitor(){
  document.addEventListener('visibilitychange', handleVisibilityChange);
}

function handleVisibilityChange(){
  if(state.isLocked) return;

  if(document.hidden){
    state.tabViolations++;
    logEvent(`Pengguna berpindah tab/aplikasi lain (pelanggaran ke-${state.tabViolations})`);

    if(state.tabViolations >= MAX_TAB_VIOLATIONS){
      state.isLocked = true;
      logEvent('Ujian dikunci otomatis karena terlalu banyak pelanggaran tab.');
    }
  } else {
    if(state.isLocked){
      showLockOverlay();
    } else {
      logEvent('Pengguna kembali ke tab ujian.');
      showTabWarning();
    }
  }
}

function showTabWarning(){
  tabWarningText.textContent =
    `Perpindahan tab tercatat (${state.tabViolations}/${MAX_TAB_VIOLATIONS}). Sisa sebelum ujian dikunci: ${MAX_TAB_VIOLATIONS - state.tabViolations}.`;
  tabWarningOverlay.classList.add('show');
}

tabWarningClose.addEventListener('click', () => {
  tabWarningOverlay.classList.remove('show');
});

function showLockOverlay(){
  lockOverlay.classList.add('show');
}

lockOverlayClose.addEventListener('click', () => {
  lockOverlay.classList.remove('show');
  finishExam('Ujian dikunci karena pelanggaran tab melebihi batas.');
});

/* =====================================================================
   FITUR 2: IDLE / AFK DETECTOR (Presence Tracker)
   ===================================================================== */
function startIdleDetector(){
  ['mousemove', 'keydown', 'click', 'scroll'].forEach(evt => {
    document.addEventListener(evt, resetIdleTimer);
  });

  setInterval(checkIdleStatus, 1000);
}

function resetIdleTimer(){
  state.lastActivity = Date.now();

  if(state.isCurrentlyAfk){
    const afkDuration = Math.floor((Date.now() - state.afkStartTime) / 1000);
    state.afkTotalSeconds += afkDuration;
    state.isCurrentlyAfk = false;
    state.isPaused = false;

    logEvent(`Pengguna kembali aktif setelah AFK selama ${afkDuration} detik.`);
    setPresence('focused');
    updateTimerDisplay();
  }
}

function checkIdleStatus(){
  if(state.isLocked) return;

  const idleSeconds = Math.floor((Date.now() - state.lastActivity) / 1000);

  if(idleSeconds >= IDLE_THRESHOLD && !state.isCurrentlyAfk){
    state.isCurrentlyAfk = true;
    state.afkStartTime = Date.now() - (IDLE_THRESHOLD * 1000);
    state.isPaused = true;

    logEvent(`Pengguna terdeteksi AFK (tidak ada aktivitas selama ${IDLE_THRESHOLD} detik). Timer dijeda.`);
    setPresence('afk');
    updateTimerDisplay();
  }
}

/* =====================================================================
   INDIKATOR PRESENCE (status pill)
   ===================================================================== */
function setPresence(status){
  if(status === 'focused'){
    presenceBadge.className = 'status-pill';
    presenceText.textContent = 'Hadir';
  } else if(status === 'afk'){
    presenceBadge.className = 'status-pill warn';
    presenceText.textContent = 'Away From Keyboard';
  }
}

/* =====================================================================
   TIMER UJIAN
   ===================================================================== */
function startTimer(){
  updateTimerDisplay();
  state.timerInterval = setInterval(() => {
    if(state.isPaused || state.isLocked) return;

    state.timeLeft--;
    updateTimerDisplay();

    if(state.timeLeft <= 0){
      finishExam('Waktu ujian habis.');
    }
  }, 1000);
}

function updateTimerDisplay(){
  const minutes = Math.floor(state.timeLeft / 60).toString().padStart(2,'0');
  const seconds = (state.timeLeft % 60).toString().padStart(2,'0');
  timerDisplay.textContent = `${minutes}:${seconds}`;
  timerDisplay.classList.toggle('paused', state.isPaused);
}

/* =====================================================================
   SELESAI UJIAN -> HITUNG SKOR & TAMPILKAN HASIL
   ===================================================================== */
function finishExam(reason){
  clearInterval(state.timerInterval);
  logEvent(`Ujian berakhir: ${reason}`);

  if(state.isCurrentlyAfk){
    const afkDuration = Math.floor((Date.now() - state.afkStartTime) / 1000);
    state.afkTotalSeconds += afkDuration;
  }

  let correctCount = 0;
  QUESTIONS.forEach((q, idx) => {
    if(state.answers[idx] === q.correct) correctCount++;
  });

  examScreen.classList.add('hidden');
  presenceBadge.classList.add('hidden');
  resultScreen.classList.remove('hidden');

  scoreNum.textContent = `${correctCount}/${QUESTIONS.length}`;
  tabSwitchCount.textContent = state.tabViolations;
  afkTotalTime.textContent = `${state.afkTotalSeconds}s`;

  logList.innerHTML = '';
  state.examLog.forEach(entry => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="time">${entry.time}</span>${entry.message}`;
    logList.appendChild(li);
  });
}

/* =====================================================================
   ULANGI UJIAN
   ===================================================================== */
restartBtn.addEventListener('click', () => {
  window.location.reload();
});