(() => {
  const RATING_KEY = 'chess_website_user_rating';
  const NOTE_KEY = 'chess_website_user_note';

  const form = document.getElementById('rate-form');
  const liveLabel = document.getElementById('rate-live-label');
  const noteInput = document.getElementById('rate-note');
  const thankYou = document.getElementById('thank-you');
  const radios = document.querySelectorAll('input[name="rate"]');

  if (!form) return;

  function showConfirmation(val, text, savedNote) {
    thankYou.hidden = false;
    thankYou.innerHTML = `Saved locally: <strong>${val} / 5 Stars</strong> — ${text}${savedNote ? `<div style="margin-top:0.35rem;font-weight:400;opacity:0.9;">"${savedNote.replace(/[<>&"]/g, '')}"</div>` : ''}`;
  }

  const savedRating = localStorage.getItem(RATING_KEY);
  const savedNote = localStorage.getItem(NOTE_KEY) || '';
  if (noteInput && savedNote) {
    noteInput.value = savedNote;
  }

  if (savedRating) {
    const match = document.querySelector(`input[name="rate"][value="${savedRating}"]`);
    if (match) {
      match.checked = true;
      const text = match.dataset.text || '';
      liveLabel.textContent = text;
      showConfirmation(savedRating, text, savedNote);
    }
  }

  radios.forEach((radio) => {
    radio.addEventListener('change', (e) => {
      const val = e.target.value;
      const text = e.target.dataset.text || '';
      liveLabel.textContent = text;
      localStorage.setItem(RATING_KEY, val);
      showConfirmation(val, text, noteInput ? noteInput.value.trim() : '');
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const checked = document.querySelector('input[name="rate"]:checked');
    const noteVal = noteInput ? noteInput.value.trim() : '';
    localStorage.setItem(NOTE_KEY, noteVal);
    if (checked) {
      localStorage.setItem(RATING_KEY, checked.value);
      showConfirmation(checked.value, checked.dataset.text || '', noteVal);
    } else {
      thankYou.hidden = false;
      thankYou.textContent = 'Please select a star rating above first.';
    }
  });
})();
