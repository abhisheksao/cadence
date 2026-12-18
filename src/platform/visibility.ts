import { AppState, type AppStateStatus } from 'react-native';

/** Whether the app is out of sight: the screen is off or another app is in front. */
export interface Visibility {
  isHidden(): boolean;
  /** Returns the unsubscribe function. */
  onChange(fn: (hidden: boolean) => void): () => void;
}

const isHidden = (state: AppStateStatus) => state === 'background';

export const visibility: Visibility = {
  isHidden: () => isHidden(AppState.currentState),
  onChange(fn) {
    const subscription = AppState.addEventListener('change', (state) => fn(isHidden(state)));
    return () => subscription.remove();
  },
};
