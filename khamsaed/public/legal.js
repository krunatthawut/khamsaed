{
const b = document.getElementById('lang'), set = () => b.querySelector('span').textContent = (window.LANG || 'th') === 'th' ? 'EN' : 'TH';
set(); b.addEventListener('click', () => { window.I18N?.set((window.LANG || 'th') === 'th' ? 'en' : 'th'); set(); });
}
