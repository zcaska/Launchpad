import assert from 'node:assert/strict';
import {
  FONT_SCALE_DEFAULT,
  FONT_SCALE_MAX,
  FONT_SCALE_MIN,
  FONT_SCALE_STORAGE_KEY,
  applyFontScale,
  loadFontScale,
  normalizeFontScale,
  saveFontScale,
} from './fontScale';
import {
  applyDeviceContext,
  classifyViewportWidth,
  formatDeviceSummary,
  isSoftwareKeyboardOpen,
  type DeviceContext,
} from './deviceContext';

// Font scale normalization & bounds
assert.equal(normalizeFontScale(undefined), FONT_SCALE_DEFAULT);
assert.equal(normalizeFontScale('bad'), FONT_SCALE_DEFAULT);
assert.equal(normalizeFontScale(50), FONT_SCALE_MIN);
assert.equal(normalizeFontScale(200), FONT_SCALE_MAX);
assert.equal(normalizeFontScale(112), 110);
assert.equal(normalizeFontScale(113), 115);
assert.equal(normalizeFontScale('125'), 125);

// Font scale persistence stays in its own device-local key
const store = new Map<string, string>();
const mockStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, value); },
};
assert.equal(loadFontScale(mockStorage), 100);
assert.equal(saveFontScale(120, mockStorage), 120);
assert.equal(store.get(FONT_SCALE_STORAGE_KEY), '120');
assert.equal(loadFontScale(mockStorage), 120);
store.set(FONT_SCALE_STORAGE_KEY, 'not-a-number');
assert.equal(loadFontScale(mockStorage), 100);

// applyFontScale sets percentage on root (clearing inline style at 100%)
const fakeRoot = {
  style: {
    fontSize: '',
    props: new Map<string, string>(),
    setProperty(name: string, value: string) { this.props.set(name, value); },
  },
  dataset: {} as Record<string, string>,
};
applyFontScale(115, fakeRoot as unknown as HTMLElement);
assert.equal(fakeRoot.style.fontSize, '115%');
assert.equal(fakeRoot.dataset.fontScale, '115');
applyFontScale(100, fakeRoot as unknown as HTMLElement);
assert.equal(fakeRoot.style.fontSize, '');
assert.equal(fakeRoot.dataset.fontScale, '100');

// Device classification
assert.equal(classifyViewportWidth(320), 'compact');
assert.equal(classifyViewportWidth(389), 'compact');
assert.equal(classifyViewportWidth(390), 'standard');
assert.equal(classifyViewportWidth(639), 'standard');
assert.equal(classifyViewportWidth(640), 'tablet');
assert.equal(classifyViewportWidth(1023), 'tablet');
assert.equal(classifyViewportWidth(1024), 'desktop');
assert.equal(classifyViewportWidth(1535), 'desktop');
assert.equal(classifyViewportWidth(1536), 'wide');

// Software keyboard heuristic
assert.equal(isSoftwareKeyboardOpen(800, 500, true), true);
assert.equal(isSoftwareKeyboardOpen(800, 720, true), false);
assert.equal(isSoftwareKeyboardOpen(800, 400, false), false);

// Device context attribute application & summary formatting
const phoneCtx: DeviceContext = {
  viewportWidth: 360,
  viewportHeight: 740,
  screenWidth: 360,
  screenHeight: 800,
  dpr: 3,
  isTouch: true,
  canHover: false,
  isStandalone: true,
  orientation: 'portrait',
  sizeClass: 'compact',
  keyboardOpen: false,
};
applyDeviceContext(phoneCtx, fakeRoot as unknown as HTMLElement);
assert.equal(fakeRoot.dataset.deviceSize, 'compact');
assert.equal(fakeRoot.dataset.input, 'touch');
assert.equal(fakeRoot.dataset.hover, 'none');
assert.equal(fakeRoot.dataset.orientation, 'portrait');
assert.equal(fakeRoot.dataset.displayMode, 'standalone');
assert.equal(fakeRoot.dataset.keyboard, 'closed');
assert.equal(fakeRoot.style.props.get('--lp-vv-height'), '740px');
assert.equal(fakeRoot.style.props.get('--lp-vv-width'), '360px');
assert.equal(formatDeviceSummary(phoneCtx), '360×740 · Touch · Installed app · 3× DPR');

console.log('Font scale and device context tests passed.');
