// vocab.js - คลังคำศัพท์ภาษาอังกฤษ ระดับชั้น ป.3 (60 คำ / 5 หมวด)
// จัดทำโดย ครูนภรัฐ

const VOCAB_CATEGORIES = {
  animals: {
    label: 'สัตว์น่ารัก',
    emoji: '🐾',
    words: [
      { word: 'elephant', phonetic: 'เอล-ละ-เฟินทฺ', meaning: 'ช้าง', emoji: '🐘' },
      { word: 'giraffe', phonetic: 'จะ-ราฟ', meaning: 'ยีราฟ', emoji: '🦒' },
      { word: 'monkey', phonetic: 'มัง-คี', meaning: 'ลิง', emoji: '🐵' },
      { word: 'rabbit', phonetic: 'แรบ-บิท', meaning: 'กระต่าย', emoji: '🐰' },
      { word: 'turtle', phonetic: 'เทอ-เทิล', meaning: 'เต่า', emoji: '🐢' },
      { word: 'tiger', phonetic: 'ไท-เกอะ', meaning: 'เสือ', emoji: '🐯' },
      { word: 'lion', phonetic: 'ไล-เอิน', meaning: 'สิงโต', emoji: '🦁' },
      { word: 'zebra', phonetic: 'ซี-บระ', meaning: 'ม้าลาย', emoji: '🦓' },
      { word: 'dolphin', phonetic: 'ดอล-ฟิน', meaning: 'โลมา', emoji: '🐬' },
      { word: 'penguin', phonetic: 'เพน-กวิน', meaning: 'เพนกวิน', emoji: '🐧' },
      { word: 'chicken', phonetic: 'ชิค-เคิน', meaning: 'ไก่', emoji: '🐔' },
      { word: 'duck', phonetic: 'ดัค', meaning: 'เป็ด', emoji: '🦆' }
    ]
  },
  food: {
    label: 'อาหารและผลไม้',
    emoji: '🍎',
    words: [
      { word: 'apple', phonetic: 'แอพ-เพิล', meaning: 'แอปเปิล', emoji: '🍎' },
      { word: 'banana', phonetic: 'บะ-นา-นะ', meaning: 'กล้วย', emoji: '🍌' },
      { word: 'orange', phonetic: 'ออ-รินจฺ', meaning: 'ส้ม', emoji: '🍊' },
      { word: 'watermelon', phonetic: 'วอ-เทอะ-เมล-เลิน', meaning: 'แตงโม', emoji: '🍉' },
      { word: 'mango', phonetic: 'แมง-โก', meaning: 'มะม่วง', emoji: '🥭' },
      { word: 'strawberry', phonetic: 'สตรอ-เบอ-รี', meaning: 'สตรอว์เบอร์รี', emoji: '🍓' },
      { word: 'rice', phonetic: 'ไรซฺ', meaning: 'ข้าว', emoji: '🍚' },
      { word: 'noodle', phonetic: 'นู-เดิล', meaning: 'ก๋วยเตี๋ยว', emoji: '🍜' },
      { word: 'bread', phonetic: 'เบรด', meaning: 'ขนมปัง', emoji: '🍞' },
      { word: 'egg', phonetic: 'เอก', meaning: 'ไข่', emoji: '🥚' },
      { word: 'milk', phonetic: 'มิลคฺ', meaning: 'นม', emoji: '🥛' },
      { word: 'water', phonetic: 'วอ-เทอะ', meaning: 'น้ำดื่ม', emoji: '💧' }
    ]
  },
  school: {
    label: 'โรงเรียนและอุปกรณ์',
    emoji: '🏫',
    words: [
      { word: 'teacher', phonetic: 'ที-เชอะ', meaning: 'คุณครู', emoji: '👩‍🏫' },
      { word: 'student', phonetic: 'สทิว-เดินทฺ', meaning: 'นักเรียน', emoji: '🧑‍🎓' },
      { word: 'pencil', phonetic: 'เพน-เซิล', meaning: 'ดินสอ', emoji: '✏️' },
      { word: 'eraser', phonetic: 'อิ-เร-เซอะ', meaning: 'ยางลบ', emoji: '🧽' },
      { word: 'ruler', phonetic: 'รู-เลอะ', meaning: 'ไม้บรรทัด', emoji: '📏' },
      { word: 'notebook', phonetic: 'โนท-บุค', meaning: 'สมุด', emoji: '📓' },
      { word: 'schoolbag', phonetic: 'สคูล-แบก', meaning: 'กระเป๋านักเรียน', emoji: '🎒' },
      { word: 'scissors', phonetic: 'ซิส-เซอสฺ', meaning: 'กรรไกร', emoji: '✂️' },
      { word: 'classroom', phonetic: 'คลาส-รูม', meaning: 'ห้องเรียน', emoji: '🏫' },
      { word: 'library', phonetic: 'ไล-เบรอ-รี', meaning: 'ห้องสมุด', emoji: '📚' },
      { word: 'blackboard', phonetic: 'แบลค-บอรฺด', meaning: 'กระดานดำ', emoji: '🧑‍🏫' },
      { word: 'computer', phonetic: 'คอม-พิว-เทอะ', meaning: 'คอมพิวเตอร์', emoji: '💻' }
    ]
  },
  daily: {
    label: 'ครอบครัวและกิจวัตร',
    emoji: '🏠',
    words: [
      { word: 'father', phonetic: 'ฟา-เธอะ', meaning: 'คุณพ่อ', emoji: '👨' },
      { word: 'mother', phonetic: 'มา-เธอะ', meaning: 'คุณแม่', emoji: '👩' },
      { word: 'sister', phonetic: 'ซิส-เทอะ', meaning: 'พี่สาว/น้องสาว', emoji: '👧' },
      { word: 'brother', phonetic: 'บรา-เธอะ', meaning: 'พี่ชาย/น้องชาย', emoji: '👦' },
      { word: 'morning', phonetic: 'มอรฺ-นิง', meaning: 'ตอนเช้า', emoji: '🌅' },
      { word: 'night', phonetic: 'ไนทฺ', meaning: 'กลางคืน', emoji: '🌙' },
      { word: 'sleep', phonetic: 'สลีพ', meaning: 'นอนหลับ', emoji: '😴' },
      { word: 'eat', phonetic: 'อีท', meaning: 'กิน/รับประทาน', emoji: '🍽️' },
      { word: 'drink', phonetic: 'ดริงคฺ', meaning: 'ดื่ม', emoji: '🥤' },
      { word: 'read', phonetic: 'รีด', meaning: 'อ่าน', emoji: '📖' },
      { word: 'write', phonetic: 'ไรทฺ', meaning: 'เขียน', emoji: '✍️' },
      { word: 'happy', phonetic: 'แฮพ-พี', meaning: 'มีความสุข', emoji: '😊' }
    ]
  },
  nature: {
    label: 'ธรรมชาติ ร่างกาย & กีฬา',
    emoji: '🌳',
    words: [
      { word: 'sun', phonetic: 'ซัน', meaning: 'ดวงอาทิตย์', emoji: '☀️' },
      { word: 'rain', phonetic: 'เรน', meaning: 'ฝน', emoji: '🌧️' },
      { word: 'flower', phonetic: 'เฟลา-เออะ', meaning: 'ดอกไม้', emoji: '🌸' },
      { word: 'mountain', phonetic: 'เมาน-เทิน', meaning: 'ภูเขา', emoji: '⛰️' },
      { word: 'river', phonetic: 'ริ-เวอะ', meaning: 'แม่น้ำ', emoji: '🏞️' },
      { word: 'rainbow', phonetic: 'เรน-โบ', meaning: 'สายรุ้ง', emoji: '🌈' },
      { word: 'eyes', phonetic: 'อายสฺ', meaning: 'ดวงตา', emoji: '👀' },
      { word: 'nose', phonetic: 'โนสฺ', meaning: 'จมูก', emoji: '👃' },
      { word: 'mouth', phonetic: 'เมาธฺ', meaning: 'ปาก', emoji: '👄' },
      { word: 'football', phonetic: 'ฟุต-บอล', meaning: 'ฟุตบอล', emoji: '⚽' },
      { word: 'swim', phonetic: 'สวิม', meaning: 'ว่ายน้ำ', emoji: '🏊' },
      { word: 'run', phonetic: 'รัน', meaning: 'วิ่ง', emoji: '🏃' }
    ]
  }
};

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getAllVocabWords() {
  return Object.values(VOCAB_CATEGORIES).flatMap(cat => cat.words);
}

function pickRoundWords(categoryKey, count = 10) {
  let pool = [];
  if (categoryKey === 'mix' || !VOCAB_CATEGORIES[categoryKey]) {
    pool = getAllVocabWords();
  } else {
    pool = VOCAB_CATEGORIES[categoryKey].words;
  }
  return shuffleArray(pool).slice(0, Math.min(count, pool.length));
}

function getQuizChoices(targetWord, roundPool) {
  const uniqueMeanings = new Set([targetWord.meaning]);
  const distractors = [];

  const candidatePool = shuffleArray([...roundPool, ...getAllVocabWords()]);
  for (const item of candidatePool) {
    if (distractors.length >= 3) break;
    if (!uniqueMeanings.has(item.meaning)) {
      uniqueMeanings.add(item.meaning);
      distractors.push(item.meaning);
    }
  }

  return shuffleArray([
    { text: targetWord.meaning, isCorrect: true },
    ...distractors.map(text => ({ text, isCorrect: false }))
  ]);
}

function speakEnglishWord(word) {
  if (!('speechSynthesis' in window) || !word) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(word);
    utter.lang = 'en-US';
    utter.rate = 0.85;
    utter.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const enVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('en-us'))
      || voices.find(v => v.lang && v.lang.toLowerCase().startsWith('en'));
    if (enVoice) utter.voice = enVoice;

    window.speechSynthesis.speak(utter);
  } catch (err) {
    // Ignore speech synthesis errors on unsupported browsers
  }
}
