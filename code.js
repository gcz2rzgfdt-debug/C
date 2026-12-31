(() => {
  const STORAGE_KEY = "my_vocab_words_v1";

  const DEFAULT_WORDS = [
    {
      id: "seed-1",
      english: "autonomy",
      meaning: "자율성",
      note: "[명사] 자기 결정권, 자치\n- 파생어: autonomous (자율적인)\n- 예문: Professionals pursue autonomy in their work."
    },
    {
      id: "seed-2",
      english: "accountability",
      meaning: "책무성, 책임",
      note: "[명사] 설명 책임, 책임을 지는 태도\n- 숙어: hold someone accountable for (~에 대해 책임을 묻다)"
    },
    {
      id: "seed-3",
      english: "premise",
      meaning: "전제, 전제로 하다",
      note: "[명사] 전제, 가정 / [동사] ~을 전제로 하다\n- 예문: The argument is premised on public trust."
    },
    {
      id: "seed-4",
      english: "privilege",
      meaning: "특권",
      note: "[명사] 특권, 혜택 / [동사] 특권을 주다"
    }
  ];

  // 상태
  let words = [];
  let searchQuery = "";
  let currentNoteWordId = null;
  let pendingDeleteWordId = null;

  // 시험 상태 (단어 데이터와 분리)
  let quizState = {
    selectedIds: new Set(),
    questions: [],
    currentIndex: 0,
    selectedMeaning: null,
    isChecked: false,
    correctCount: 0,
    wrongCount: 0
  };

  // DOM 요소
  const navButtons = document.querySelectorAll(".nav-btn");
  const views = {
    list: document.getElementById("view-list"),
    add: document.getElementById("view-add"),
    quiz: document.getElementById("view-quiz")
  };

  const searchInput = document.getElementById("searchInput");
  const clearSearchBtn = document.getElementById("clearSearchBtn");
  const wordCountText = document.getElementById("wordCountText");
  const wordListEl = document.getElementById("wordList");
  const emptyListState = document.getElementById("emptyListState");

  const addWordForm = document.getElementById("addWordForm");
  const englishInput = document.getElementById("englishInput");
  const meaningInput = document.getElementById("meaningInput");
  const initialNoteInput = document.getElementById("initialNoteInput");

  // 메모 모달
  const noteModal = document.getElementById("noteModal");
  const modalWordTitle = document.getElementById("modalWordTitle");
  const modalWordMeaning = document.getElementById("modalWordMeaning");
  const modalNoteTextarea = document.getElementById("modalNoteTextarea");
  const saveNoteBtn = document.getElementById("saveNoteBtn");
  const cancelNoteBtn = document.getElementById("cancelNoteBtn");
  const closeModalBtn = document.getElementById("closeModalBtn");

  // 삭제 확인 모달
  const confirmModal = document.getElementById("confirmModal");
  const confirmMessage = document.getElementById("confirmMessage");
  const confirmDeleteBtn = document.getElementById("confirmDeleteBtn");
  const cancelDeleteBtn = document.getElementById("cancelDeleteBtn");

  // 시험 DOM
  const quizSetup = document.getElementById("quizSetup");
  const quizActive = document.getElementById("quizActive");
  const quizResult = document.getElementById("quizResult");
  const selectedCountText = document.getElementById("selectedCountText");
  const selectAllBtn = document.getElementById("selectAllBtn");
  const deselectAllBtn = document.getElementById("deselectAllBtn");
  const startQuizBtn = document.getElementById("startQuizBtn");
  const quizScopeList = document.getElementById("quizScopeList");

  const quizProgressText = document.getElementById("quizProgressText");
  const abortQuizBtn = document.getElementById("abortQuizBtn");
  const quizWordText = document.getElementById("quizWordText");
  const quizOptionsEl = document.getElementById("quizOptions");
  const checkAnswerBtn = document.getElementById("checkAnswerBtn");
  const nextQuestionBtn = document.getElementById("nextQuestionBtn");
  const quizFeedback = document.getElementById("quizFeedback");
  const feedbackBanner = document.getElementById("feedbackBanner");
  const feedbackNoteContent = document.getElementById("feedbackNoteContent");

  const resultTotal = document.getElementById("resultTotal");
  const resultCorrect = document.getElementById("resultCorrect");
  const resultWrong = document.getElementById("resultWrong");
  const retryQuizBtn = document.getElementById("retryQuizBtn");
  const backToScopeBtn = document.getElementById("backToScopeBtn");

  const toastEl = document.getElementById("toast");
  let toastTimer = null;

  // 유틸리티
  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add("hidden");
    }, 2200);
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function generateId() {
    return `w-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  // 저장소
  function loadWords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        words = DEFAULT_WORDS.map((item) => ({ ...item }));
        saveWords();
        return;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        words = [];
        return;
      }
      words = parsed
        .filter((item) => item && typeof item.english === "string" && typeof item.meaning === "string")
        .map((item) => ({
          id: typeof item.id === "string" ? item.id : generateId(),
          english: item.english.trim(),
          meaning: item.meaning.trim(),
          note: typeof item.note === "string" ? item.note : ""
        }));
    } catch (err) {
      console.error("단어 불러오기 오류:", err);
      words = [];
      showToast("저장된 단어를 불러오는 중 문제가 발생했습니다.");
    }
  }

  function saveWords() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(words));
    } catch (err) {
      console.error("단어 저장 오류:", err);
      showToast("브라우저 저장 공간에 기록하지 못했습니다.");
    }
  }

  // 화면 전환
  function switchView(viewName) {
    navButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });
    Object.entries(views).forEach(([key, el]) => {
      el.classList.toggle("active", key === viewName);
    });

    if (viewName === "list") {
      renderWordList();
    } else if (viewName === "quiz") {
      syncQuizSelectionWithWords();
      renderQuizScope();
    }
  }

  // 단어 목록 렌더링
  function getFilteredWords() {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return words;
    return words.filter(
      (w) =>
        w.english.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q)
    );
  }

  function renderWordList() {
    const filtered = getFilteredWords();
    wordCountText.textContent = searchQuery.trim()
      ? `검색 결과: ${filtered.length}개 / 전체 ${words.length}개`
      : `총 ${words.length}개 단어`;

    wordListEl.innerHTML = "";

    if (filtered.length === 0) {
      emptyListState.classList.remove("hidden");
      return;
    }
    emptyListState.classList.add("hidden");

    const fragment = document.createDocumentFragment();

    filtered.forEach((word) => {
      const li = document.createElement("li");
      li.className = "word-item";

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "word-trigger";
      trigger.addEventListener("click", () => openNoteModal(word.id));

      const engSpan = document.createElement("span");
      engSpan.className = "word-english";
      engSpan.textContent = word.english;
      trigger.appendChild(engSpan);

      if (word.note && word.note.trim().length > 0) {
        const badge = document.createElement("span");
        badge.className = "note-badge";
        badge.textContent = "메모";
        trigger.appendChild(badge);
      }

      const meaningDiv = document.createElement("div");
      meaningDiv.className = "word-meaning";
      meaningDiv.textContent = word.meaning;

      const actionsDiv = document.createElement("div");
      actionsDiv.className = "word-actions";

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-delete-sm";
      delBtn.textContent = "삭제";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openDeleteConfirm(word.id);
      });

      actionsDiv.appendChild(delBtn);

      li.appendChild(trigger);
      li.appendChild(meaningDiv);
      li.appendChild(actionsDiv);
      fragment.appendChild(li);
    });

    wordListEl.appendChild(fragment);
  }

  // 단어 추가
  function handleAddWord(e) {
    e.preventDefault();
    const english = englishInput.value.trim();
    const meaning = meaningInput.value.trim();
    const note = initialNoteInput.value.trim();

    if (!english || !meaning) {
      showToast("영어 단어와 한글 뜻을 모두 입력해 주세요.");
      return;
    }

    const isDuplicate = words.some(
      (w) => w.english.toLowerCase() === english.toLowerCase()
    );
    if (isDuplicate) {
      showToast(`"${english}" 단어는 이미 등록되어 있습니다.`);
      return;
    }

    const newWord = {
      id: generateId(),
      english,
      meaning,
      note
    };

    words.push(newWord);
    saveWords();

    addWordForm.reset();
    showToast(`"${english}" 단어가 추가되었습니다.`);
    switchView("list");
  }

  // 메모 모달
  function openNoteModal(wordId) {
    const word = words.find((w) => w.id === wordId);
    if (!word) return;
    currentNoteWordId = wordId;
    modalWordTitle.textContent = word.english;
    modalWordMeaning.textContent = word.meaning;
    modalNoteTextarea.value = word.note || "";
    noteModal.classList.remove("hidden");
    modalNoteTextarea.focus();
  }

  function closeNoteModal() {
    currentNoteWordId = null;
    noteModal.classList.add("hidden");
  }

  function saveNote() {
    if (!currentNoteWordId) return;
    const word = words.find((w) => w.id === currentNoteWordId);
    if (!word) return;
    word.note = modalNoteTextarea.value.trim();
    saveWords();
    renderWordList();
    showToast("메모가 저장되었습니다.");
    closeNoteModal();
  }

  // 삭제 확인 모달
  function openDeleteConfirm(wordId) {
    const word = words.find((w) => w.id === wordId);
    if (!word) return;
    pendingDeleteWordId = wordId;
    confirmMessage.textContent = `"${word.english}" 단어를 단어장에서 삭제할까요?`;
    confirmModal.classList.remove("hidden");
  }

  function closeDeleteConfirm() {
    pendingDeleteWordId = null;
    confirmModal.classList.add("hidden");
  }

  function confirmDelete() {
    if (!pendingDeleteWordId) return;
    const target = words.find((w) => w.id === pendingDeleteWordId);
    words = words.filter((w) => w.id !== pendingDeleteWordId);
    quizState.selectedIds.delete(pendingDeleteWordId);
    saveWords();
    renderWordList();
    renderQuizScope();
    showToast(target ? `"${target.english}" 단어가 삭제되었습니다.` : "삭제되었습니다.");
    closeDeleteConfirm();
  }

  // 시험 범위 동기화 및 렌더링
  function syncQuizSelectionWithWords() {
    const validIds = new Set(words.map((w) => w.id));
    quizState.selectedIds.forEach((id) => {
      if (!validIds.has(id)) quizState.selectedIds.delete(id);
    });
  }

  function updateQuizSelectionUI() {
    const count = quizState.selectedIds.size;
    selectedCountText.textContent = `선택됨: ${count}개`;
    startQuizBtn.disabled = count < 1;
  }

  function renderQuizScope() {
    quizScopeList.innerHTML = "";
    if (words.length === 0) {
      const li = document.createElement("li");
      li.className = "quiz-scope-item";
      li.style.padding = "20px";
      li.style.textAlign = "center";
      li.style.color = "#6b7280";
      li.textContent = "먼저 단어를 추가해 주세요.";
      quizScopeList.appendChild(li);
      updateQuizSelectionUI();
      return;
    }

    const fragment = document.createDocumentFragment();
    words.forEach((word) => {
      const li = document.createElement("li");
      li.className = "quiz-scope-item";

      const label = document.createElement("label");
      label.className = "quiz-scope-label";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = quizState.selectedIds.has(word.id);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          quizState.selectedIds.add(word.id);
        } else {
          quizState.selectedIds.delete(word.id);
        }
        updateQuizSelectionUI();
      });

      const wordSpan = document.createElement("span");
      wordSpan.className = "scope-word";
      wordSpan.textContent = word.english;

      const meaningSpan = document.createElement("span");
      meaningSpan.className = "scope-meaning";
      meaningSpan.textContent = word.meaning;

      label.appendChild(checkbox);
      label.appendChild(wordSpan);
      label.appendChild(meaningSpan);
      li.appendChild(label);
      fragment.appendChild(li);
    });

    quizScopeList.appendChild(fragment);
    updateQuizSelectionUI();
  }

  // 객관식 4지선다 생성 (중복 없는 뜻 보장)
  function buildChoices(targetWord, scopeWords) {
    const chosenMeanings = [targetWord.meaning];
    const usedNormalized = new Set([targetWord.meaning.trim().toLowerCase()]);

    const addDistractorsFrom = (pool) => {
      for (const candidate of shuffleArray(pool)) {
        if (chosenMeanings.length >= 4) break;
        const norm = candidate.meaning.trim().toLowerCase();
        if (!usedNormalized.has(norm)) {
          usedNormalized.add(norm);
          chosenMeanings.push(candidate.meaning);
        }
      }
    };

    // 1순위: 시험 범위 내 다른 단어
    addDistractorsFrom(scopeWords.filter((w) => w.id !== targetWord.id));

    // 2순위: 범위가 4개 미만이면 전체 단어장에서 보충
    if (chosenMeanings.length < 4) {
      addDistractorsFrom(words.filter((w) => w.id !== targetWord.id));
    }

    return shuffleArray(chosenMeanings);
  }

  function startQuiz() {
    const selectedWords = words.filter((w) => quizState.selectedIds.has(w.id));
    if (selectedWords.length === 0) {
      showToast("최소 1개 이상의 단어를 선택해 주세요.");
      return;
    }

    const shuffledTargets = shuffleArray(selectedWords);
    quizState.questions = shuffledTargets.map((word) => ({
      wordId: word.id,
      english: word.english,
      answerMeaning: word.meaning,
      options: buildChoices(word, selectedWords)
    }));
    quizState.currentIndex = 0;
    quizState.selectedMeaning = null;
    quizState.isChecked = false;
    quizState.correctCount = 0;
    quizState.wrongCount = 0;

    quizSetup.classList.add("hidden");
    quizResult.classList.add("hidden");
    quizActive.classList.remove("hidden");

    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const total = quizState.questions.length;
    const current = quizState.questions[quizState.currentIndex];

    quizState.selectedMeaning = null;
    quizState.isChecked = false;

    quizProgressText.textContent = `문제 ${quizState.currentIndex + 1} / ${total}`;
    quizWordText.textContent = current.english;

    quizOptionsEl.innerHTML = "";
    current.options.forEach((optionText) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";
      btn.textContent = optionText;
      btn.addEventListener("click", () => {
        if (quizState.isChecked) return;
        quizState.selectedMeaning = optionText;
        quizOptionsEl.querySelectorAll(".option-btn").forEach((el) => {
          el.classList.toggle("selected", el.textContent === optionText);
        });
        checkAnswerBtn.disabled = false;
      });
      quizOptionsEl.appendChild(btn);
    });

    checkAnswerBtn.disabled = true;
    checkAnswerBtn.classList.remove("hidden");
    nextQuestionBtn.classList.add("hidden");
    quizFeedback.classList.add("hidden");
  }

  function checkAnswer() {
    if (quizState.isChecked || !quizState.selectedMeaning) return;

    const current = quizState.questions[quizState.currentIndex];
    const isCorrect = current.options.includes(quizState.selectedMeaning) &&
      quizState.selectedMeaning === current.answerMeaning;

    quizState.isChecked = true;
    if (isCorrect) {
      quizState.correctCount += 1;
    } else {
      quizState.wrongCount += 1;
    }

    quizOptionsEl.querySelectorAll(".option-btn").forEach((btn) => {
      btn.disabled = true;
      if (btn.textContent === current.answerMeaning) {
        btn.classList.add("correct-option");
      } else if (btn.textContent === quizState.selectedMeaning && !isCorrect) {
        btn.classList.add("wrong-option");
      }
    });

    feedbackBanner.className = `feedback-banner ${isCorrect ? "correct" : "wrong"}`;
    feedbackBanner.textContent = isCorrect
      ? "정답입니다!"
      : `오답입니다. 정답은 "${current.answerMeaning}"입니다.`;

    const latestWord = words.find((w) => w.id === current.wordId);
    const noteText = latestWord && latestWord.note && latestWord.note.trim().length > 0
      ? latestWord.note
      : "저장된 메모가 없습니다.";
    feedbackNoteContent.textContent = noteText;

    quizFeedback.classList.remove("hidden");
    checkAnswerBtn.classList.add("hidden");
    nextQuestionBtn.textContent =
      quizState.currentIndex + 1 < quizState.questions.length ? "다음 문제" : "결과 보기";
    nextQuestionBtn.classList.remove("hidden");
  }

  function handleNextQuestion() {
    if (quizState.currentIndex + 1 < quizState.questions.length) {
      quizState.currentIndex += 1;
      renderQuizQuestion();
    } else {
      showQuizResult();
    }
  }

  function showQuizResult() {
    quizActive.classList.add("hidden");
    quizResult.classList.remove("hidden");

    resultTotal.textContent = String(quizState.questions.length);
    resultCorrect.textContent = String(quizState.correctCount);
    resultWrong.textContent = String(quizState.wrongCount);
  }

  function returnToQuizScope() {
    quizActive.classList.add("hidden");
    quizResult.classList.add("hidden");
    quizSetup.classList.remove("hidden");
    renderQuizScope();
  }

  // 이벤트 바인딩
  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderWordList();
  });

  clearSearchBtn.addEventListener("click", () => {
    searchInput.value = "";
    searchQuery = "";
    renderWordList();
    searchInput.focus();
  });

  addWordForm.addEventListener("submit", handleAddWord);

  saveNoteBtn.addEventListener("click", saveNote);
  cancelNoteBtn.addEventListener("click", closeNoteModal);
  closeModalBtn.addEventListener("click", closeNoteModal);
  noteModal.querySelector(".modal-backdrop").addEventListener("click", closeNoteModal);

  confirmDeleteBtn.addEventListener("click", confirmDelete);
  cancelDeleteBtn.addEventListener("click", closeDeleteConfirm);
  confirmModal.querySelector(".modal-backdrop").addEventListener("click", closeDeleteConfirm);

  selectAllBtn.addEventListener("click", () => {
    words.forEach((w) => quizState.selectedIds.add(w.id));
    renderQuizScope();
  });

  deselectAllBtn.addEventListener("click", () => {
    quizState.selectedIds.clear();
    renderQuizScope();
  });

  startQuizBtn.addEventListener("click", startQuiz);
  abortQuizBtn.addEventListener("click", returnToQuizScope);
  checkAnswerBtn.addEventListener("click", checkAnswer);
  nextQuestionBtn.addEventListener("click", handleNextQuestion);
  retryQuizBtn.addEventListener("click", startQuiz);
  backToScopeBtn.addEventListener("click", returnToQuizScope);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!noteModal.classList.contains("hidden")) closeNoteModal();
      if (!confirmModal.classList.contains("hidden")) closeDeleteConfirm();
    }
  });

  // 초기화
  loadWords();
  renderWordList();
  renderQuizScope();
})();
