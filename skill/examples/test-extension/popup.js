let n = 0;
document.getElementById('btn').addEventListener('click', () => {
  n += 1;
  document.body.classList.add('done');
  document.getElementById('status').textContent = `Clicked ${n} time${n > 1 ? 's' : ''} ✓`;
});
