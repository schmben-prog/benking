/** Tägliche Kalendertermine mit Hinweis, in lokaler Zeit (ohne Zeitzone). */
export function buildIcs(times, startKey, url) {
  const day = startKey.replaceAll('-', '');
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const events = times.flatMap((t) => {
    const hm = t.replace(':', '');
    return [
      'BEGIN:VEVENT', `UID:nachklang-${hm}@nachklang.local`, `DTSTAMP:${stamp}`,
      `DTSTART:${day}T${hm}00`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY',
      'SUMMARY:Nachklang: Wie war dein Tag?', `URL:${url}`, 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Wie war dein Tag?', 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT',
    ];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nachklang//DE', ...events, 'END:VCALENDAR', ''].join('\r\n');
}
