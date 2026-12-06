try {
  document.documentElement.dataset.theme = localStorage.getItem('creditsignal-theme') === 'light' ? 'light' : 'dark';
} catch {
  document.documentElement.dataset.theme = 'dark';
}
