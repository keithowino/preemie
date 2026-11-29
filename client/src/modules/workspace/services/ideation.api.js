import { ApiError, request } from "@/platform/index.js";

/**
|--------------------------------------------------
| Ideation API
|--------------------------------------------------
*/

/**
|--------------------------------------------------
| Response validation
|--------------------------------------------------
*/

/**
 * Extracts the data payload from a successful API response envelope.
 *
 * @param {object} payload - The server response envelope.
 * @param {string} operation - The operation being performed.
 * @returns {object} The response data.
 * @throws {ApiError} When the response does not match the expected structure.
 */
function getResponseData(payload, operation) {
	if (
		payload?.success !== true ||
		typeof payload?.data?.generationId !== "string" ||
		payload.data.generationId.trim().length === 0 ||
		!Array.isArray(payload?.data?.concepts)
	) {
		throw new ApiError(
			`The server returned an invalid response during ${operation}.`,
			{
				status: payload.status,
				code: "INVALID_RESPONSE",
				details: null,
			},
		);
	}

	return payload.data;
}

/**
 * Creates and persists an ideation through the backend API.
 *
 * @param {{
 *   materials: Array<object>,
 *   constraints?: object
 * }} input - Validated ideation input.
 *
 * @returns {Promise<object>} The persisted ideation data.
 *
 * @throws {ApiError} When the request fails or the response is invalid.
 */
export async function createIdeation(input) {
	const response = await request.post("/ideations", input);

	const data = getResponseData(response, "idea generation");

	return data;
}

/**
 * Retrieves a persisted ideation by its generation ID.
 *
 * @param {string} generationId
 * @returns {Promise<object>} The persisted ideation data.
 * @throws {ApiError} When retrieval fails or the response is invalid.
 */
export async function getIdeation(generationId) {
	const response = await request.get(
		`/ideations/${encodeURIComponent(generationId)}`,
	);

	const data = getResponseData(response, "idea lookup");

	return data;
}
