export const RESET_APP_STATE = 'app/resetState';
export const resetAppState = () => ({ type: RESET_APP_STATE });

export interface ApiSliceWithReset {
  util: {
    resetApiState: () => { type: string };
  };
}

const registeredSlices: ApiSliceWithReset[] = [];

export function registerApiSliceForReset(slice: ApiSliceWithReset) {
  if (!registeredSlices.includes(slice)) {
    registeredSlices.push(slice);
  }
}

export function resetAllApiCaches(dispatch: (action: unknown) => unknown) {
  for (const api of registeredSlices) {
    try {
      dispatch(api.util.resetApiState());
    } catch {
      // Ignore if unmounted or already reset
    }
  }
}