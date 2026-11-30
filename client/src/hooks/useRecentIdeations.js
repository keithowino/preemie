import { useQuery } from "@tanstack/react-query";

import { listIdeations } from "@/modules/workspace/services/ideation.api.js";

/**
 * Shared query-key namespace for persisted ideations.
 *
 * Keeping the list parameters inside the key ensures that
 * different pagination configurations have separate caches.
 */
export const ideationQueryKeys = {
	all: ["ideations"],

	lists: () => [...ideationQueryKeys.all, "list"],

	list: (params) => [...ideationQueryKeys.lists(), params],

	detail: (generationId) => [
		...ideationQueryKeys.all,
		"detail",
		generationId,
	],
};

/**
 * Retrieves the authenticated user's recent ideations.
 *
 * @param {{page?: number, limit?: number}} params
 */
export function useRecentIdeations({ page = 1, limit = 10 } = {}) {
	const query = useQuery({
		queryKey: ideationQueryKeys.list({ page, limit }),

		queryFn: () => listIdeations({ page, limit }),
	});

	return {
		ideations: query.data?.items ?? [],

		pagination: query.data?.pagination ?? null,

		isLoading: query.isLoading,
		isFetching: query.isFetching,
		isError: query.isError,
		error: query.error,

		refetch: query.refetch,
	};
}
