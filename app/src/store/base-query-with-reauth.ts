import {
  BaseQueryFn,
  FetchArgs,
  fetchBaseQuery,
  FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";

import {
  API_URL,
  setToken,
  setRefreshToken,
  clearToken,
  clearRefreshToken,
  getToken,
  clearLocation,
} from "@/constants/api";

import { setCredentials, clearCredentials } from "./authSlice";

import { jwtToAuthUser } from "./decode-jwt";

import type { RootState, AppDispatch } from "./store";

import { normalizeFormData } from "@/utils/form-data-polyfill";

import { resetAllApiCaches, resetAppState } from "./reset-store";

// ---------------------------------------------
// Base Query
// ---------------------------------------------

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_URL,

  // Prevent requests from staying pending indefinitely
  timeout: 60000,

  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as RootState).auth.token;

    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    return headers;
  },
});

// ---------------------------------------------
// Shared Refresh Promise
// ---------------------------------------------

let refreshPromise: Promise<string | null> | null = null;

// ---------------------------------------------
// Refresh Access Token
// ---------------------------------------------

export async function refreshAccessToken(
  dispatch: AppDispatch,
  getState: () => RootState,
): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const refreshToken = getState().auth.refreshToken;

        if (!refreshToken) {
          console.log("No refresh token found");
          return null;
        }

        console.log("Refreshing access token...");

        const controller = new AbortController();

        const refreshResult = await rawBaseQuery(
          {
            url: "/auth/refresh",
            method: "POST",
            body: { refreshToken },
          },
          { dispatch, getState, signal: controller.signal } as any,
          {},
        );

        if (refreshResult.error) {
          console.error("Token refresh failed:", refreshResult.error);

          return null;
        }

        const data = refreshResult.data as
          | {
              accessToken?: string;
              refreshToken?: string;
            }
          | undefined;

        if (!data?.accessToken || !data?.refreshToken) {
          console.error("Invalid refresh response");
          return null;
        }

        const refreshedUser = jwtToAuthUser(data.accessToken);

        const user = refreshedUser
          ? {
              ...refreshedUser,
              name: refreshedUser.name ?? getState().auth.user?.name,
            }
          : getState().auth.user;

        // Update Redux store
        dispatch(
          setCredentials({
            user,
            token: data.accessToken,
            refreshToken: data.refreshToken,
          }),
        );

        // Persist tokens only if the session was already persisted
        const wasPersisted = await getToken();

        if (wasPersisted) {
          await setToken(data.accessToken);
          await setRefreshToken(data.refreshToken);
        }

        console.log("Access token refreshed successfully");

        return data.accessToken;
      } catch (error) {
        console.error("Refresh token error:", error);
        return null;
      }
    })().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

// ---------------------------------------------
// Base Query With Reauthentication
// ---------------------------------------------

export const baseQueryWithReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  try {
    // Normalize FormData for React Native
    if (
      typeof args !== "string" &&
      args.body &&
      typeof args.body === "object" &&
      ((typeof FormData !== "undefined" && args.body instanceof FormData) ||
        typeof (args.body as any).getParts === "function" ||
        Array.isArray((args.body as any)._parts))
    ) {
      normalizeFormData(args.body as FormData);
    }

    // First API request
    let result = await rawBaseQuery(args, api, extraOptions);

    const requestUrl = typeof args === "string" ? args : args.url;
    const isAuthEndpoint =
      requestUrl.includes("/auth/login") ||
      requestUrl.includes("/auth/register") ||
      requestUrl.includes("/auth/refresh");

    // Handle unauthorized response
    if (result.error?.status === 401 && !isAuthEndpoint) {
      console.log("401 detected. Trying token refresh...");

      const newAccessToken = await refreshAccessToken(
        api.dispatch as AppDispatch,
        api.getState as () => RootState,
      );

      if (newAccessToken) {
        // Retry original request with refreshed token
        result = await rawBaseQuery(args, api, extraOptions);

        console.log("Original request retried");
      } else {
        console.log("Session expired. Clearing credentials...");

        // Clear API caches
        resetAllApiCaches(api.dispatch as AppDispatch);

        // Reset application state
        api.dispatch(resetAppState());

        // Clear authentication
        api.dispatch(clearCredentials());

        await clearToken();
        await clearRefreshToken();
        await clearLocation();
      }
    }

    return result;
  } catch (error) {
    console.error("Base Query Unexpected Error:", error);

    return {
      error: {
        status: "CUSTOM_ERROR",
        error: error instanceof Error ? error.message : "Something went wrong",
      },
    };
  }
};