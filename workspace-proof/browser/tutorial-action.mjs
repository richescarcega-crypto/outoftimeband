// Recording only. Ring the control, hold on it while the line names it (at least HOLD_MS, so a viewer finds it before
// anything moves), tap, then let the new screen sit (AFTER_MS) before the next step. Returns when the ring went up and
// when the tap landed (ms), so the recorder can report the shortest hold.
export const HOLD_MS = 1800, AFTER_MS = 2000;
/** `settle`, when given, replaces the AFTER_MS hold: e.g. wait only until the toast the tap brings is up, so its line
 *  can start at once (Rich: a toast is spoken about while it's up). */
export async function performLessonTap(page, target, finishLine, settle = null) {

  await target.scrollIntoViewIfNeeded();
  const pointAtTarget = () => target.evaluate(el => window.__spot(el.getBoundingClientRect()));
  await pointAtTarget();
  const ringAt = Date.now();
  let tapAt;
  try {
    await Promise.all([finishLine(), page.waitForTimeout(HOLD_MS - 180)]);
    await pointAtTarget();
    await page.waitForTimeout(180);
    tapAt = Date.now();
    await target.click();
  } finally {
    await page.evaluate(() => window.__spot(null));
  }
  if (settle) await settle(); else await page.waitForTimeout(AFTER_MS);
  return { ringAt, tapAt };
}

export const pointerStyle = `
#__spot {
  box-sizing:border-box;
  outline:3px solid #61ffe4;
  box-shadow:0 0 0 5px #112238!important;
  animation:none!important;
}
#__spot::after {
  content:"";
  position:absolute;
  top:-18px;
  left:50%;
  transform:translateX(-50%);
  border:8px solid transparent;
  border-top:14px solid #61ffe4;
  border-bottom:0;
  filter:drop-shadow(0 1px 1px #112238);
}
#__spot[data-below]::after {
  top:auto;
  bottom:-18px;
  transform:translateX(-50%) rotate(180deg);
}`;
