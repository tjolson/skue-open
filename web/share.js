'use strict';

// Only the score, colour bands and distances go on the clipboard.
function shareText(results) {
  const total = results.reduce((sum, r) => sum + r.score, 0);
  const points = words.score(number.format(total));
  return [
    words.title,
    total === MAX_SCORE * results.length ? `✨ ${points} ✨` : points,
    results.map(r => SQUARES[r.band]).join(''),
    results.map(r => r.metres).join(' · ') + '\u00a0m',
  ].join('\n');
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Browsers can restrict clipboard access on local files and HTTP.
    const input = el('textarea');
    const focused = document.activeElement;
    try {
      input.value = text;
      input.readOnly = true;
      input.style.cssText = 'position:fixed;opacity:0';
      document.body.append(input);
      input.select();
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      input.remove();
      focused?.focus({ preventScroll: true });
    }
  }
}

function enableSharing(prefix, results) {
  const share = $(prefix + 'share');
  const copy = $(prefix + 'copy');
  const status = $(prefix + 'note');
  const text = shareText(results);
  let timer;
  share.hidden = !navigator.share;
  share.onclick = async () => {
    try {
      await navigator.share({ text });
    } catch (error) {
      if (error.name !== 'AbortError') {
        status.classList.remove('silent');
        status.textContent = words.shareError;
      }
    }
  };
  copy.onclick = async () => {
    clearTimeout(timer);
    const ok = await copyText(text);
    copy.textContent = ok ? words.copied : words.copy;
    status.classList.toggle('silent', ok);
    status.textContent = ok ? words.copyStatus : words.copyError;
    timer = setTimeout(() => {
      copy.textContent = words.copy;
      status.textContent = '';
    }, 2200);
  };
}
