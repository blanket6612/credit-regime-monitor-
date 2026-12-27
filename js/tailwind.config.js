/* Tailwind Play CDN Configuration — Unified Pretendard Font Series */
if (typeof tailwind !== 'undefined') {
  const PRETENDARD_SERIES = [
    '"Pretendard Variable"',
    'Pretendard',
    '"Pretendard STD"',
    '"Pretendard GOV"',
    '"Pretendard JP"',
    '-apple-system',
    'BlinkMacSystemFont',
    'system-ui',
    'Roboto',
    '"Helvetica Neue"',
    '"Segoe UI"',
    '"Apple SD Gothic Neo"',
    '"Noto Sans KR"',
    '"Malgun Gothic"',
    'sans-serif'
  ];

  tailwind.config = {
    darkMode: ['selector', '[data-theme="dark"]'],
    theme: {
      extend: {
        fontFamily: {
          sans: PRETENDARD_SERIES,
          mono: PRETENDARD_SERIES,
          serif: PRETENDARD_SERIES
        }
      }
    }
  };
}
