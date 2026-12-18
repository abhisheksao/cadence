import { AppState, type AppStateStatus } from 'react-native';

import { visibility } from './visibility';

describe('visibility (CT11)', () => {
  const setState = (state: AppStateStatus) =>
    Object.defineProperty(AppState, 'currentState', { value: state, configurable: true });

  it.each([
    ['active', false],
    ['inactive', false],
    ['background', true],
  ] as const)('%s: hidden is %s', (state, hidden) => {
    setState(state);
    expect(visibility.isHidden()).toBe(hidden);
  });

  it('reports changes until unsubscribed', () => {
    let change: ((s: AppStateStatus) => void) | undefined;
    const remove = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
      change = fn as (s: AppStateStatus) => void;
      return { remove } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    const seen: boolean[] = [];
    const unsubscribe = visibility.onChange((hidden) => seen.push(hidden));
    change!('background');
    change!('active');
    expect(seen).toEqual([true, false]);
    unsubscribe();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
