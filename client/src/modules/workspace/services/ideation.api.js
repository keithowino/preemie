import { ApiError, request } from "@/platform/index.js";

/**
|--------------------------------------------------
| Ideation API
|--------------------------------------------------
*/

/**
 * Extracts a successful API response payload.
 *
 * @param {object} payload - The server response envelope.
 * @param {string} operation - The operation being performed.
 * @returns {object} The response data.
 * @throws {ApiError} When the response does not match the expected structure.
 */
function getResponseData(payload, operation) {
	if (payload?.success !== true) {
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
 * Validates an individual generation response.
 */
function validateGeneration(payload, operation) {
	const data = getResponseData(payload, operation);

	if (
		!data ||
		typeof data.generationId !== "string" ||
		data.generationId.trim().length === 0 ||
		!Array.isArray(data.concepts)
	) {
		throw new ApiError(
			`The server returned invalid generation data during ${operation}.`,
			{
				status: payload?.status,
				code: "INVALID_RESPONSE",
				details: null,
			},
		);
	}

	return data;
}

/**
 * Creates and persists an ideation.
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

	return validateGeneration(response, "idea generation");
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

	return validateGeneration(response, "idea lookup");
}

/**
 * Retrieves the authenticated user's persisted ideations.
 *
 * @param {{page?: number, limit?: number}} params
 * @returns {Promise<{items: Array<object>, pagination: object}>}
 */
export async function listIdeations({ page = 1, limit = 10 } = {}) {
	const response = await request.get("/ideations", {
		params: { page, limit },
	});

	const data = getResponseData(response, "ideation listing");

	if (
		!data ||
		!Array.isArray(data.items) ||
		!data.pagination ||
		typeof data.pagination !== "object"
	) {
		throw new ApiError("The server returned an invalid ideation listing.", {
			status: response?.status,
			code: "INVALID_RESPONSE",
			details: null,
		});
	}

	return data;
}

/**
 * Deletes a generation belonging to the authenticated user.
 *
 * @param {string} generationId
 * @returns {Promise<null>}
 */
export async function deleteIdeation(generationId) {
	const response = await request.delete(
		`/ideations/${encodeURIComponent(generationId)}`,
	);

	const data = getResponseData(response, "ideation deletion");

	if (data !== null) {
		throw new ApiError(
			"The server returned an invalid deletion response.",
			{
				status: response?.status,
				code: "INVALID_RESPONSE",
				details: null,
			},
		);
	}

	return data;
}
