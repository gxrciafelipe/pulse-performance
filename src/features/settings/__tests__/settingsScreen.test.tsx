/**
 * Settings screen max HR input wiring: sanitize, save only valid values,
 * show the error, and apply the saved value to the next session.
 */
import React from 'react';
import { Alert, BackHandler, TextInput } from 'react-native';
import SettingsScreen from '../../../../app/(tabs)/settings';
import AnalysisScreen from '../../../../app/(tabs)/analysis';
import { SettingsProvider, shouldBlockLeavingSettings, useSettings } from '../SettingsContext';
import { LiveSessionProvider, useLiveSession } from '../../live/LiveSessionContext';
import type { SensorAdapter } from '../../../sensors/contracts';
import { act, allTexts, hasText, renderTree } from '../../../testing/renderText';
import type { ReactTestRenderer } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../components/DevicePicker', () => () => null);
jest.mock('../../../sensors/ble/BleContext', () => ({
  useBle: () => null,
  useOptionalBle: () => null,
}));

const fakeAdapter = (): SensorAdapter => ({
  id: 'fake', displayName: 'Fake', source: 'mock',
  capabilities: { heartRate: true, battery: false, rrIntervals: false },
  state: 'idle', batteryPercent: null,
  start() {}, stop() {},
  onStateChange: () => () => {}, onSample: () => () => {}, onBattery: () => () => {},
});

const ERROR = 'Enter a whole number between 100 and 220.';

function setup() {
  let settings!: ReturnType<typeof useSettings>;
  let live!: ReturnType<typeof useLiveSession>;
  function Probe() {
    settings = useSettings();
    live = useLiveSession();
    return null;
  }
  const tree = renderTree(
    <SettingsProvider>
      <LiveSessionProvider adapterFactory={fakeAdapter}>
        <Probe />
        <SettingsScreen />
        <AnalysisScreen />
      </LiveSessionProvider>
    </SettingsProvider>,
  );
  return { tree, get settings() { return settings; }, get live() { return live; } };
}

function maxHrInput(tree: ReactTestRenderer) {
  return tree.root.findAllByType(TextInput)
    .find(n => n.props.accessibilityLabel === 'Maximum heart rate in beats per minute')!;
}

function type(tree: ReactTestRenderer, text: string) {
  act(() => { maxHrInput(tree).props.onChangeText(text); });
}

describe('Settings max HR input', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('starts at the 195 demo value with a numeric keypad', () => {
    const env = setup();
    expect(maxHrInput(env.tree).props.value).toBe('195');
    expect(maxHrInput(env.tree).props.keyboardType).toBe('number-pad');
    expect(hasText(env.tree, 'Using 195 bpm. Applies to the next session.')).toBe(true);
  });

  test.each(['99', '221', '', '0'])('%p shows the error and keeps the saved value', text => {
    const env = setup();
    type(env.tree, text);
    expect(hasText(env.tree, ERROR)).toBe(true);
    expect(env.settings.maxHr).toBe(195);
  });

  test('non-digit characters are stripped while typing', () => {
    const env = setup();
    type(env.tree, '1a8.5');
    expect(maxHrInput(env.tree).props.value).toBe('185');
    expect(env.settings.maxHr).toBe(185);
  });

  test('after an invalid entry the last valid value is kept', () => {
    const env = setup();
    type(env.tree, '170');
    type(env.tree, '17');
    expect(hasText(env.tree, ERROR)).toBe(true);
    expect(env.settings.maxHr).toBe(170);
  });

  test('a valid value applies to the next session', () => {
    const env = setup();
    type(env.tree, '180');
    expect(hasText(env.tree, 'Using 180 bpm. Applies to the next session.')).toBe(true);
    act(() => { env.live.startSession(); });
    expect(allTexts(env.tree)).toContain('Max HR used: 180 bpm (fixed at session start)');
  });
});

describe('leaving Settings with an invalid max HR', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('tab changes are blocked only while the field is invalid, and never to Settings itself', () => {
    expect(shouldBlockLeavingSettings(true, 'index')).toBe(true);
    expect(shouldBlockLeavingSettings(true, 'analysis')).toBe(true);
    expect(shouldBlockLeavingSettings(true, 'settings')).toBe(false);
    expect(shouldBlockLeavingSettings(false, 'index')).toBe(false);
  });

  test('invalid entry marks the field invalid; fixing it clears the flag', () => {
    const env = setup();
    expect(env.settings.maxHrInputInvalid).toBe(false);
    type(env.tree, '99');
    expect(env.settings.maxHrInputInvalid).toBe(true);
    type(env.tree, '180');
    expect(env.settings.maxHrInputInvalid).toBe(false);
  });

  test('Android back is consumed with an explanation while invalid, released once fixed', () => {
    // Typed from the library so the test compiles across react-native typings.
    type BackHandlerFn = Parameters<typeof BackHandler.addEventListener>[1];
    const handlers: BackHandlerFn[] = [];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, h) => {
      handlers.push(h);
      return { remove: () => { handlers.splice(handlers.indexOf(h), 1); } };
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const env = setup();
    expect(handlers).toHaveLength(0);

    type(env.tree, '99');
    expect(handlers).toHaveLength(1);
    expect((handlers[0] as (...args: unknown[]) => unknown)(undefined)).toBe(true);
    expect(alert).toHaveBeenCalledWith(
      'Fix max HR first',
      'Max HR must be a whole number between 100 and 220 before leaving Settings. The last valid value (195 bpm) is still in use.',
      expect.any(Array),
    );

    type(env.tree, '180');
    expect(handlers).toHaveLength(0);
  });
});
