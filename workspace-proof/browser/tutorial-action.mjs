// Recording only. Wait for the spoken line, leave time to find the named control, then show its result.
export async function performLessonTap(page, target, finishLine) {

  await target.scrollIntoViewIfNeeded();
  const pointAtTarget = () => target.evaluate(el => window.__spot(el.getBoundingClientRect()));
  await pointAtTarget();
  try {
    await Promise.all([finishLine(), page.waitForTimeout(500)]);
    await pointAtTarget();
    await page.waitForTimeout(180);
    await target.click();
  } finally {
    await page.evaluate(() => window.__spot(null));
  }
  await page.waitForTimeout(420);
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
