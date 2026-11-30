import { useMutation, useQueryClient } from "@tanstack/react-query";

import { deleteIdeation } from "@/modules/workspace/services/ideation.api.js";

import { ideationQueryKeys } from "./useRecentIdeations.js";

/**
 * Deletes a persisted ideation and invalidates related queries.
 */
export function useDeleteIdeation() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: deleteIdeation,

		onSuccess: async (_, generationId) => {
			await Promise.all([
				queryClient.invalidateQueries({
					queryKey: ideationQueryKeys.lists(),
				}),

				queryClient.removeQueries({
					queryKey: ideationQueryKeys.detail(generationId),
					exact: true,
				}),
			]);
		},
	});
}
