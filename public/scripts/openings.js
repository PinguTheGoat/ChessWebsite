/* Lists every lesson under its first move, linking straight to the video. */
document.querySelectorAll('[data-lessons]').forEach((list) => {
  const key = list.dataset.lessons;
  window.CHESS_VIDEOS[key].items.forEach((item, i) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = `/pages/openings/${key}.html?v=${i}`;
    a.textContent = item.title;
    li.append(a);
    list.append(li);
  });
});
