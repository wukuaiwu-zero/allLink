// Run only in an isolated profile owned by the test runner.
(() => {
  const byAction = (action) => document.querySelector('[data-do="' + action + '"]');
  const text = (id) => byAction('device:' + id)?.innerText || '';
  if (!document.querySelector('#top')?.innerText.includes('体验家庭') ||
      document.querySelectorAll('.card').length !== 10 ||
      localStorage.getItem('alllink.link')) return 'unexpected household';
  byAction('run:movie').click();
  if (!text('light.living_room_main').includes('15%')) return 'light failed';
  if (!text('cover.curtain').includes('开合 0%')) return 'curtain failed';
  if (!text('switch.tv').includes('已开启')) return 'tv failed';
  if (document.querySelector('#al-film')?.getAttribute('opacity') !== '1') return 'illustration failed';
  const saved = JSON.parse(localStorage.getItem('alllink.demo'));
  return saved?.events[0]?.message?.includes('观影') ? 'PASS' : 'storage failed';
})();
