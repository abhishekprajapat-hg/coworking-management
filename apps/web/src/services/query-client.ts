import { QueryClient } from "@tanstack/react-query";
import { ApiClientError } from "./api-client.js";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error instanceof ApiClientError && [401, 403].includes(error.status)) {
          return false;
        }

        return failureCount < 1;
      },
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
});
