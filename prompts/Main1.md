### Stage 6 — Workspace ownership integration

Let's proceed to integrate this stage

- Replace sample sidebar ideations with actual user generations.
- Implement personal generation listing.
- Add loading, empty and error states.
- Implement deletion from the sidebar.
- Connect the Library page to the authenticated user's resources.
- Implement appropriate workspace navigation.

Here are the current state(s) of the following:

```text
~\server\src\app\routes\api.js
```

```js
import { Router } from "express";
import { database } from "../bootstrap/index.js";
import { success } from "../lib/index.js";

import { authRoutes, ideationRoutes } from "../../modules/index.js";

const router = Router();

/**
 * Health check
 */
router.get("/health", (req, res) => {
	const databaseConnected = database.isDatabaseConnected();

	return success(
		res,
		{
			status: databaseConnected ? "healthy" : "degraded",
			api: "up",
			database: databaseConnected ? "connected" : "disconnected",
		},
		databaseConnected
			? "API is healthy."
			: "API is running but database is unavailable.",
	);
});

router.use("/auth", authRoutes);
router.use("/ideations", ideationRoutes);

export default router;
```

```text
~\server\src\modules\ideations\routes\ideation.routes.js
```

```js
import { Router } from "express";

import authenticate from "../../identity/middleware/authenticate.js";

import { createIdeationController } from "../controllers/index.js";
import { ideationRepository } from "../repositories/index.js";
import { createIdeationService } from "../services/index.js";
import { geminiProvider } from "../providers/index.js";

import {
	generationRateLimiter,
	retrievalRateLimiter,
} from "../../../app/index.js";

/**
 * The route ordering is also intentional: POST / handles creation,
 * while GET /:generationId handles retrieval. Both are relative
 * to the ideation router.
 */

/**
 * All routes in this router require authentication.
 *
 * Authentication is applied before route-specific rate limiting
 * and controller execution.
 */

const router = Router();

const ideationService = createIdeationService({
	provider: geminiProvider,
	repository: ideationRepository,
});

const controller = createIdeationController({
	ideationService,
});

router.use(authenticate);

router.post("/", generationRateLimiter, controller.create);

router.get("/", retrievalRateLimiter, controller.list);

router.get(
	"/:generationId",
	retrievalRateLimiter,
	controller.getByGenerationId,
);

router.delete("/:generationId", retrievalRateLimiter, controller.remove);

export default router;
```

```text
~\server\src\modules\ideations\controllers\ideation.controller.js
```

```js
import {
	AppError,
	asyncHandler,
	ErrorCodes,
	HTTP_STATUS,
	success,
	validateRequest,
} from "../../../app/index.js";

import {
	createIdeationBodySchema,
	generationIdParamSchema,
	listIdeationsQuerySchema,
} from "../validators/index.js";

/**
 * Accepts an injected service, so we can test the controller
 * without calling Gemini or connecting to MongoDB.
 */
export function createIdeationController({ ideationService }) {
	if (
		typeof ideationService?.create !== "function" ||
		typeof ideationService?.getByGenerationId !== "function" ||
		typeof ideationService?.list !== "function" ||
		typeof ideationService?.deleteByGenerationId !== "function"
	) {
		throw new TypeError("A compatible ideation service is required.");
	}

	const create = asyncHandler(async (req, res) => {
		const { body } = validateRequest(
			{ body: createIdeationBodySchema },
			req,
		);

		const generation = await ideationService.create(body, req.user._id);

		return success(
			res,
			generation,
			"Ideation generated successfully.",
			HTTP_STATUS.CREATED,
		);
	});

	const getByGenerationId = asyncHandler(async (req, res) => {
		const { params } = validateRequest(
			{ params: generationIdParamSchema },
			req,
		);

		const generation = await ideationService.getByGenerationId(
			params.generationId,
			req.user._id,
		);

		if (!generation) {
			throw new AppError(
				"Ideation generation not found.",
				HTTP_STATUS.NOT_FOUND,
				ErrorCodes.NOT_FOUND,
			);
		}

		return success(res, generation, "Ideation retrieved successfully.");
	});

	const list = asyncHandler(async (req, res) => {
		const { query } = validateRequest(
			{ query: listIdeationsQuerySchema },
			req,
		);

		const result = await ideationService.list(req.user._id, query);

		return success(res, result, "Ideations retrieved successfully.");
	});

	const remove = asyncHandler(async (req, res) => {
		const { params } = validateRequest(
			{ params: generationIdParamSchema },
			req,
		);

		const deleted = await ideationService.deleteByGenerationId(
			params.generationId,
			req.user._id,
		);

		if (!deleted) {
			throw new AppError(
				"Ideation generation not found.",
				HTTP_STATUS.NOT_FOUND,
				ErrorCodes.NOT_FOUND,
			);
		}

		return success(res, null, "Ideation deleted successfully.");
	});

	return {
		create,
		getByGenerationId,
		list,
		remove,
	};
}
```

```text
~\server\src\modules\ideations\validators\ideation.schema.js
```

```js
import { z } from "zod";

/**
|--------------------------------------------------
| Shared primitives
|--------------------------------------------------
*/

const nonEmptyText = z.string().trim().min(1).max(500);

const textList = z.array(z.string().trim().min(1).max(1000)).max(20);

/**
|--------------------------------------------------
| User input
|--------------------------------------------------
*/

export const ideationMaterialSchema = z.object({
	name: nonEmptyText,

	quantity: z.number().positive().optional(),

	// unit: z.string().trim().min(1).max(30).optional(),
	unit: z.string().trim().max(30).optional(),

	condition: z.string().trim().max(200).optional(),

	specifications: z.record(z.string(), z.string().trim().max(200)).optional(),
});

export const createIdeationBodySchema = z
	.object({
		materials: z.array(ideationMaterialSchema).min(1).max(30),

		constraints: z
			.object({
				goal: z.string().trim().max(500).optional(),

				environment: z.string().trim().max(300).optional(),

				skillLevel: z
					.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"])
					.optional(),

				notes: z.string().trim().max(1500).optional(),
			})
			.optional(),
	})
	.strict();

/**
|--------------------------------------------------
| Generated concept
|--------------------------------------------------
*/

export const conceptTypeSchema = z.enum([
	"REPURPOSE",
	"IMPROVEMENT",
	"NOVEL_INVENTION",
]);

const feasibilitySchema = z.object({
	level: z.enum(["LOW", "MEDIUM", "HIGH"]),
	rationale: nonEmptyText,
});

const billOfMaterialsItemSchema = z.object({
	name: nonEmptyText,

	quantity: z.number().positive().finite().optional(),

	unit: z.string().trim().min(1).max(30).optional(),

	source: z.enum(["AVAILABLE", "ADDITIONAL"]),

	specifications: z.record(z.string(), z.string().trim().max(200)).optional(),

	purpose: nonEmptyText,
});

const buildStepSchema = z.object({
	order: z.number().int().positive(),

	title: nonEmptyText,

	description: z.string().trim().min(1).max(2000),

	checkpoint: z.string().trim().max(500).optional(),
});

export const ideationConceptSchema = z.object({
	id: z.uuid(),

	type: conceptTypeSchema,

	title: nonEmptyText,

	summary: z.string().trim().min(1).max(1000),

	rationale: z.string().trim().min(1).max(2000),

	feasibility: feasibilitySchema,

	complexity: z.enum(["LOW", "MEDIUM", "HIGH"]),

	billOfMaterials: z.array(billOfMaterialsItemSchema).min(1).max(40),

	buildPlan: z.object({
		tools: z.array(z.string().trim().min(1).max(200)).max(20),

		steps: z.array(buildStepSchema).min(1).max(20),
	}),

	/**
	|--------------------------------------------------
	| Explain the scientific or engineering ideas behind 
	| the concept.
	|--------------------------------------------------
	*/
	scientificPrinciples: z
		.array(z.string().trim().min(1).max(1000))
		.min(1)
		.max(10),

	/**
	|--------------------------------------------------
	| Record constraints, assumptions, and anything 
	| not yet verified.
	|--------------------------------------------------
	*/
	limitations: z.array(z.string().trim().min(1).max(1000)).min(1).max(20),

	assumptions: textList,

	safetyWarnings: textList.min(1),

	tests: textList,
});

/**
|--------------------------------------------------
| Complete generation output
|--------------------------------------------------
*/
export const ideationGenerationOutputSchema = z
	.object({
		concepts: z
			.array(ideationConceptSchema)
			.length(3)
			.refine(
				(concepts) =>
					new Set(concepts.map((concept) => concept.type)).size === 3,
				{
					message:
						"Generation must contain one concept of each required type.",
				},
			),
	})
	.strict();

/**
|--------------------------------------------------
| Retrieval parameters
|--------------------------------------------------
*/
export const generationIdParamSchema = z.object({
	generationId: z.uuid(),
});

/**
|--------------------------------------------------
| Ideation listing parameters
|--------------------------------------------------
*/
export const listIdeationsQuerySchema = z
	.object({
		page: z.coerce.number().int().min(1).default(1),

		limit: z.coerce.number().int().min(1).max(100).default(10),
	})
	.strict();
```

```rest
### create and persist an ideation

POST {{baseUrl}}/ideations
Authorization: Bearer {{accessToken}}
Content-Type: application/json
Accept: application/json

{
  "materials": [
    {
      "name": "Plastic bottles",
      "quantity": 5,
      "unit": "pieces",
      "condition": "Clean and intact"
    },
    {
      "name": "Scrap wood",
      "quantity": 4,
      "unit": "pieces",
      "condition": "Dry and usable"
    }
  ],
  "constraints": {
    "goal": "Create useful household items from available materials",
    "environment": "Small home workshop",
    "skillLevel": "BEGINNER",
    "notes": "Prefer simple hand tools and low-cost additional materials."
  }
}
```

Response:

```json
{
	"success": true,
	"message": "Ideation generated successfully.",
	"data": {
		"generationId": "cf5020a8-9226-4ace-8c10-4fb18ac16991",
		"input": {
			"materials": [
				{
					"name": "Plastic bottles",
					"quantity": 5,
					"unit": "pieces",
					"condition": "Clean and intact"
				},
				{
					"name": "Scrap wood",
					"quantity": 4,
					"unit": "pieces",
					"condition": "Dry and usable"
				}
			],
			"constraints": {
				"goal": "Create useful household items from available materials",
				"environment": "Small home workshop",
				"skillLevel": "BEGINNER",
				"notes": "Prefer simple hand tools and low-cost additional materials."
			}
		},
		"concepts": [
			{
				"id": "ae2e22b1-5bdc-4ae5-b2d4-72ce6c2ef33f",
				"type": "REPURPOSE",
				"title": "Self-Watering Vertical Planter",
				"summary": "Convert plastic bottles into a tiered vertical watering system for small herbs.",
				"rationale": "Uses the structural properties of plastic bottles to create a gravity-fed irrigation system, maximizing space in a small home.",
				"feasibility": {
					"level": "HIGH",
					"rationale": "The design relies on basic fluid dynamics and simple mechanical assembly."
				},
				"complexity": "LOW",
				"billOfMaterials": [
					{
						"name": "Plastic bottles",
						"quantity": 5,
						"unit": "pieces",
						"source": "AVAILABLE",
						"purpose": "Planter reservoirs"
					},
					{
						"name": "Nylon cord",
						"quantity": 2,
						"unit": "meters",
						"source": "ADDITIONAL",
						"purpose": "Suspending the bottles"
					}
				],
				"buildPlan": {
					"tools": ["Scissors", "Utility knife", "Drill"],
					"steps": [
						{
							"order": 1,
							"title": "Bottle Preparation",
							"description": "Cut the bottom third of the bottles off."
						},
						{
							"order": 2,
							"title": "Drainage",
							"description": "Drill small holes in the bottle caps for slow water release."
						},
						{
							"order": 3,
							"title": "Assembly",
							"description": "Thread cord through the sides of the bottles to create a vertical chain."
						}
					]
				},
				"scientificPrinciples": [
					"Capillary action",
					"Gravity-fed irrigation"
				],
				"limitations": [
					"Requires regular cleaning to prevent algae buildup",
					"Load-bearing capacity of the cord is unverified"
				],
				"assumptions": [
					"The bottles are structurally sound enough to hold soil weight"
				],
				"safetyWarnings": [
					"Use caution when cutting plastic to avoid sharp burrs",
					"Ensure the hanging mechanism is secure to prevent falling hazards"
				],
				"tests": [
					"Fill with water to check for leaks",
					"Suspend with weight to check for structural integrity"
				]
			},
			{
				"id": "c9630de4-2277-4679-9094-6624df32c6ac",
				"type": "IMPROVEMENT",
				"title": "Modular Scrap Wood Organizer",
				"summary": "Create a modular storage rack from scrap wood to better organize the workshop.",
				"rationale": "Improves workshop efficiency by providing a dedicated, stable space for tools instead of loose storage.",
				"feasibility": {
					"level": "HIGH",
					"rationale": "Standard woodworking techniques are sufficient for this build."
				},
				"complexity": "MEDIUM",
				"billOfMaterials": [
					{
						"name": "Scrap wood",
						"quantity": 4,
						"unit": "pieces",
						"source": "AVAILABLE",
						"purpose": "Structure and shelving"
					},
					{
						"name": "Wood screws",
						"quantity": 12,
						"unit": "pieces",
						"source": "ADDITIONAL",
						"purpose": "Fastening structural joints"
					}
				],
				"buildPlan": {
					"tools": ["Hand saw", "Screwdriver", "Measuring tape"],
					"steps": [
						{
							"order": 1,
							"title": "Measuring",
							"description": "Measure tools to determine shelf spacing."
						},
						{
							"order": 2,
							"title": "Cutting",
							"description": "Cut wood pieces to size using the hand saw."
						},
						{
							"order": 3,
							"title": "Assembly",
							"description": "Fasten pieces together using wood screws."
						}
					]
				},
				"scientificPrinciples": [
					"Structural load distribution",
					"Friction-based fastening"
				],
				"limitations": [
					"Subject to the quality and dimensions of existing scrap wood",
					"Not rated for heavy machinery"
				],
				"assumptions": ["The scrap wood is not brittle or rotten"],
				"safetyWarnings": [
					"Wear eye protection when sawing",
					"Ensure the structure is stable before placing heavy tools on it"
				],
				"tests": [
					"Wobble test to ensure stability",
					"Load test with light hand tools"
				]
			},
			{
				"id": "a9820700-d0b6-42c1-a565-9a1337344d87",
				"type": "NOVEL_INVENTION",
				"title": "Hydraulic-Dampened Workshop Tool Stand",
				"summary": "Utilize plastic bottles as pneumatic-style dampeners for a light-duty tool stand base.",
				"rationale": "Explores the use of compressed air within sealed bottles to provide vibration isolation for a workbench.",
				"feasibility": {
					"level": "LOW",
					"rationale": "Requires precise sealing of bottles to function as dampeners, which is difficult without specialized valves."
				},
				"complexity": "HIGH",
				"billOfMaterials": [
					{
						"name": "Plastic bottles",
						"quantity": 4,
						"unit": "pieces",
						"source": "AVAILABLE",
						"purpose": "Air-filled dampening pods"
					},
					{
						"name": "Scrap wood",
						"quantity": 2,
						"unit": "pieces",
						"source": "AVAILABLE",
						"purpose": "Base and top plate"
					}
				],
				"buildPlan": {
					"tools": ["Sealant", "Drill"],
					"steps": [
						{
							"order": 1,
							"title": "Sealing",
							"description": "Ensure bottle caps are airtight using sealant."
						},
						{
							"order": 2,
							"title": "Placement",
							"description": "Position four sealed, air-filled bottles between the two pieces of wood."
						},
						{
							"order": 3,
							"title": "Securing",
							"description": "Lightly attach the top plate to the base such that the bottles remain compressed."
						}
					]
				},
				"scientificPrinciples": [
					"Boyle's Law (compression of gases)",
					"Damping (vibration reduction)"
				],
				"limitations": [
					"Safety of pressurized containers has not been established",
					"Bottles may rupture under excessive weight"
				],
				"assumptions": [
					"The plastic material can withstand pressure without immediate fatigue"
				],
				"safetyWarnings": [
					"Do not over-pressurize bottles as they may burst",
					"Safety has not been established for this pressurized container concept; do not use for heavy or dangerous tools"
				],
				"tests": [
					"Check for air leaks over 24 hours",
					"Observation of vibration reduction during light tool use"
				]
			}
		],
		"_id": "6b0c06ced296eee059572fce",
		"createdAt": "2026-11-29T11:04:46.889Z",
		"updatedAt": "2026-11-29T11:04:46.889Z"
	}
}
```

```rest
### Retrieve generation

GET {{baseUrl}}/ideations/{{generationId}}
Authorization: Bearer {{accessToken}}
Accept: application/json
```

Response:

```json
{
	"success": true,
	"message": "Ideation retrieved successfully.",
	"data": {
		"_id": "6b0c06ced296eee059572fce",
		"generationId": "cf5020a8-9226-4ace-8c10-4fb18ac16991",
		"input": {
			"materials": [...],
			"constraints": {...}
		},
		"concepts": [...],
		"createdAt": "2026-11-29T11:04:46.889Z",
		"updatedAt": "2026-11-29T11:04:46.889Z"
	}
}
```

```rest
### Retrieve generations

GET {{baseUrl}}/ideations
Authorization: Bearer {{accessToken}}
Accept: application/json
```

and

```rest
GET {{baseUrl}}/ideations?page=1&limit=10
Authorization: Bearer {{accessToken}}
Accept: application/json
```

both their responses would resemble:

```json
{
	"success": true,
	"message": "Ideations retrieved successfully.",
	"data": {
		"items": [
			{
				"_id": "6b0c06ced296eee059572fce",
				"generationId": "cf5020a8-9226-4ace-8c10-4fb18ac16991",
				"input": {
					"materials": [...],
					"constraints": {...}
				},
				"concepts": [...],
				"createdAt": "2026-11-29T11:04:46.889Z",
				"updatedAt": "2026-11-29T11:04:46.889Z"
			}
		],
		"pagination": {
			"page": 1,
			"limit": 10,
			"total": 1,
			"totalPages": 1,
			"hasNextPage": false,
			"hasPreviousPage": false
		}
	}
}
```

```rest
### Delete generation

DELETE {{baseUrl}}/ideations/{{generationId}}
Authorization: Bearer {{accessToken}}
Accept: application/json
```

Response:

```json
{ "success": true, "message": "Ideation deleted successfully.", "data": null }
```

```text
~\client\src\App.jsx
```

```jsx
import { AppProviders, AppRouter } from "./app/index.js";

export default function App() {
	return (
		<AppProviders>
			<AppRouter />
		</AppProviders>
	);
}
```

```text
~\client\src\app\providers\AppProviders.jsx
```

```jsx
/**
 * Later this will possibly compose providers such as:
 * - Authentication
 * - API
 * - Query client
 * - Theme
 * - Notifications
 * - Localization
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";

import { TooltipProvider } from "@/components/ui/tooltip.jsx";
import {
	IdentityProvider,
	NotificationProvider,
	ThemeProvider,
} from "@/platform/index.js";

/**
|--------------------------------------------------
| Query client configuration
|--------------------------------------------------
*/

/**
 * Shared server-state configuration.
 *
 * Policies:
 *
 * - Caching: Query data remains fresh for 30 seconds.
 * - Retries: Eligible transient query failures are retried once.
 * - Client errors: HTTP 4xx responses are not automatically retried.
 * - Mutations: No global mutation retry is configured.
 *
 * Query functions should be reserved for read operations. State-changing
 * requests must use mutations or explicit service calls with appropriate
 * idempotency guarantees.
 */
const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			staleTime: 30_000,

			/**
			 * Retry eligible transient query failures at most once.
			 *
			 * TanStack Query passes failureCount = 0 for the first failure.
			 * Therefore, failureCount < 1 permits one retry.
			 */
			retry: (failureCount, error) => {
				const status = error?.status ?? error?.response?.status;

				/**
				 * Do not retry HTTP client errors, including:
				 * - 400 Bad Request
				 * - 401 Unauthorized
				 * - 403 Forbidden
				 * - 404 Not Found
				 * - 408 Request Timeout
				 * - 409 Conflict
				 * - 429 Too Many Requests
				 *
				 * Authentication refresh is handled separately by the
				 * API client's response interceptor.
				 */
				if (Number.isInteger(status) && status >= 400 && status < 500) {
					return false;
				}

				/**
				 * Permit at most one retry for eligible failures,
				 * including network errors and server-side 5xx errors.
				 */
				return failureCount < 1;
			},
		},

		mutations: {
			/**
			 * State-changing operations must not be retried automatically.
			 *
			 * In particular, repeating a generation POST after a timeout
			 * could create another persisted ideation.
			 */
			retry: false,
		},
	},
});

/**
|--------------------------------------------------
| Application providers
|--------------------------------------------------
*/
export function AppProviders({ children }) {
	return (
		<ThemeProvider>
			<NotificationProvider>
				<IdentityProvider>
					<QueryClientProvider client={queryClient}>
						<HelmetProvider>
							<TooltipProvider>{children}</TooltipProvider>
						</HelmetProvider>
					</QueryClientProvider>
				</IdentityProvider>
			</NotificationProvider>
		</ThemeProvider>
	);
}
```

```text
~\client\src\platform\notifications\NotificationProvider.jsx
```

```jsx
import { useCallback, useMemo, useRef, useState } from "react";

import NotificationContext from "./NotificationContext.jsx";

import { ToastViewport } from "@/components/toast/index.js";

/**
 * Default lifetime, in milliseconds, for each notification kind.
 * Callers can override per-toast via `{ duration }`.
 */
const DEFAULT_DURATIONS = {
	info: 5000,
	success: 4000,
	warning: 7000,
	error: 8000,
};

/** Absolute bounds so a caller can't accidentally create a stuck or invisible toast. */
const MIN_DURATION = 1000;
const MAX_DURATION = 30000;

/** Defense-in-depth cap: a runaway loop shouldn't be able to brick the viewport. */
const MAX_VISIBLE = 5;

let toastCounter = 0;

function nextToastId() {
	toastCounter += 1;
	return `toast-${Date.now().toString(36)}-${toastCounter}`;
}

function clampDuration(value, fallback) {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		return fallback;
	}

	return Math.min(Math.max(value, MIN_DURATION), MAX_DURATION);
}

/**
 * Notification provider.
 *
 * Renders the toast viewport as a sibling of `children` so that calls to
 * `notify.error(...)` from any descendant render into a fixed layer that
 * is not constrained by the caller's DOM position.
 *
 * `renderToast` lets the app substitute a different toast body without
 * touching the provider — useful if you later want a toast that supports
 * an "action" button or a link.
 */
export function NotificationProvider({ children, renderToast }) {
	const [toasts, setToasts] = useState([]);

	/**
	 * Latest callbacks per toast id, so a paused toast can resume its
	 * timer without the provider storing timers in React state.
	 * (Timers are side effects; state is for render.)
	 */
	const timersRef = useRef(new Map());

	const removeToast = useCallback((id) => {
		setToasts((current) => current.filter((toast) => toast.id !== id));

		const timer = timersRef.current.get(id);

		if (timer) {
			clearTimeout(timer);
			timersRef.current.delete(id);
		}
	}, []);

	const scheduleRemoval = useCallback(
		(toast) => {
			if (!toast.duration || toast.duration <= 0) {
				return;
			}

			const timer = setTimeout(() => {
				removeToast(toast.id);
			}, toast.duration);

			timersRef.current.set(toast.id, timer);
		},
		[removeToast],
	);

	const clearTimer = useCallback((id) => {
		const timer = timersRef.current.get(id);

		if (timer) {
			clearTimeout(timer);
			timersRef.current.delete(id);
		}
	}, []);

	/**
	 * Core push. All `notify.<kind>(...)` calls funnel through here.
	 *
	 * Returning the id lets a caller correlate a specific toast with a
	 * later `dismiss` call, which is useful when a request's lifecycle
	 * outlives the initial notification (e.g., "uploading..." -> "done").
	 */
	const push = useCallback(
		(kind, message, options = {}) => {
			if (typeof message !== "string" || message.trim().length === 0) {
				// A silent no-op is worse than a visible failure for a
				// developer mistake; throw so it shows up in tests.
				throw new Error(
					"Notification message must be a non-empty string.",
				);
			}

			const duration = clampDuration(
				options.duration,
				DEFAULT_DURATIONS[kind] ?? DEFAULT_DURATIONS.info,
			);

			const id = options.id ?? nextToastId();

			const toast = {
				id,
				kind,
				message: message.trim(),
				description:
					typeof options.description === "string"
						? options.description
						: null,
				duration,
				createdAt: Date.now(),
			};

			setToasts((current) => {
				// Replace a toast with the same id (useful for "loading" ->
				// "success" transitions without the stack jumping).
				const withoutExisting = current.filter(
					(existing) => existing.id !== id,
				);

				const next = [...withoutExisting, toast];

				// Cap visible toasts. Drop the oldest overflow, and clear
				// its pending timer so it doesn't try to remove a toast
				// that is no longer in state.
				if (next.length > MAX_VISIBLE) {
					const overflow = next.slice(0, next.length - MAX_VISIBLE);

					overflow.forEach((entry) => clearTimer(entry.id));

					return next.slice(next.length - MAX_VISIBLE);
				}

				return next;
			});

			scheduleRemoval(toast);

			return id;
		},
		[scheduleRemoval, clearTimer],
	);

	const dismiss = useCallback(
		(id) => {
			removeToast(id);
		},
		[removeToast],
	);

	const clear = useCallback(() => {
		setToasts((current) => {
			current.forEach((toast) => clearTimer(toast.id));
			return [];
		});
	}, [clearTimer]);

	// Pause/resume hooks handed to the toast viewport. They mutate timers
	// imperatively rather than via state so a hover doesn't cause a
	// re-render of the provider (and therefore of every consumer).
	const pause = useCallback(
		(id) => {
			clearTimer(id);
		},
		[clearTimer],
	);

	const resume = useCallback(
		(id) => {
			const toast = toasts.find((entry) => entry.id === id);

			if (toast) {
				scheduleRemoval(toast);
			}
		},
		[toasts, scheduleRemoval],
	);

	const value = useMemo(
		() => ({
			info: (message, options) => push("info", message, options),
			success: (message, options) => push("success", message, options),
			warning: (message, options) => push("warning", message, options),
			error: (message, options) => push("error", message, options),
			push,
			dismiss,
			clear,
		}),
		[push, dismiss, clear],
	);

	return (
		<NotificationContext.Provider value={value}>
			{children}

			<ToastViewport
				toasts={toasts}
				onDismiss={dismiss}
				onPause={pause}
				onResume={resume}
				renderToast={renderToast}
			/>
		</NotificationContext.Provider>
	);
}

export default NotificationProvider;
```

```text
~\client\src\platform\notifications\NotificationContext.jsx
```

```jsx
import { createContext } from "react";

const NotificationContext = createContext(null);

export default NotificationContext;
```

```text
~\client\src\components\toast\ToastViewport.jsx
```

```jsx
import Toast from "./Toast.jsx";

/**
 * Fixed-position stack of toasts.
 *
 * Layout:
 *   - Anchored to the top-right of the viewport on desktop.
 *   - Anchored to the bottom on small screens, where a top-right
 *     stack would collide with the mobile browser chrome.
 *
 * Accessibility:
 *   - `aria-live="polite"` provides a fallback announcement path for
 *     assistive technologies that do not implement `role="status"` on
 *     individual toasts.
 *   - `aria-relevant="additions"` avoids re-reading the whole stack
 *     when one toast dismisses.
 */
export default function ToastViewport({
	toasts,
	onDismiss,
	onPause,
	onResume,
	renderToast,
}) {
	if (toasts.length === 0) {
		return null;
	}

	return (
		<div
			aria-live="polite"
			aria-relevant="additions"
			aria-label="Notifications"
			className="pointer-events-none fixed inset-x-3 bottom-3 z-50 flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:top-4 sm:bottom-auto sm:w-full sm:max-w-sm"
		>
			{toasts.map((toast) => (
				<Toast
					key={toast.id}
					toast={toast}
					onDismiss={onDismiss}
					onPause={onPause}
					onResume={onResume}
					renderToast={renderToast}
				/>
			))}
		</div>
	);
}
```

```text
~\client\src\components\toast\Toast.jsx
```

```jsx
/**
 * One toast.
 *
 * - `role` and `aria-live` depend on the toast kind: errors and warnings
 *   interrupt; info and success wait for a pause.
 * - The whole toast is not a button — that would make the text hard to
 *   select and trap focus incorrectly. Only the dismiss control is
 *   interactive.
 * - Hovering or focusing the toast pauses the auto-dismiss timer.
 */

const STYLES = {
	info: {
		container: "border-blue-200 bg-blue-50 text-blue-900",
		title: "text-blue-900",
		description: "text-blue-800",
		close: "text-blue-700 hover:bg-blue-100",
		icon: "text-blue-700",
	},

	success: {
		container: "border-green-200 bg-green-50 text-green-900",
		title: "text-green-900",
		description: "text-green-800",
		close: "text-green-700 hover:bg-green-100",
		icon: "text-green-700",
	},

	warning: {
		container: "border-amber-200 bg-amber-50 text-amber-900",
		title: "text-amber-900",
		description: "text-amber-800",
		close: "text-amber-700 hover:bg-amber-100",
		icon: "text-amber-700",
	},

	error: {
		container: "border-red-200 bg-red-50 text-red-900",
		title: "text-red-900",
		description: "text-red-800",
		close: "text-red-700 hover:bg-red-100",
		icon: "text-red-700",
	},
};

const ICONS = {
	info: (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<circle cx="12" cy="12" r="10" />
			<line x1="12" y1="16" x2="12" y2="12" />
			<line x1="12" y1="8" x2="12.01" y2="8" />
		</svg>
	),
	success: (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d="M20 6 9 17l-5-5" />
		</svg>
	),
	warning: (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
			<line x1="12" y1="9" x2="12" y2="13" />
			<line x1="12" y1="17" x2="12.01" y2="17" />
		</svg>
	),
	error: (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<circle cx="12" cy="12" r="10" />
			<line x1="15" y1="9" x2="9" y2="15" />
			<line x1="9" y1="9" x2="15" y2="15" />
		</svg>
	),
};

export default function Toast({
	toast,
	onDismiss,
	onPause,
	onResume,
	renderToast,
}) {
	const style = STYLES[toast.kind] ?? STYLES.info;

	const isAssertive = toast.kind === "error" || toast.kind === "warning";

	const role = isAssertive ? "alert" : "status";
	const ariaLive = isAssertive ? "assertive" : "polite";

	function handleMouseEnter() {
		onPause?.(toast.id);
	}

	function handleMouseLeave() {
		onResume?.(toast.id);
	}

	function handleFocus() {
		onPause?.(toast.id);
	}

	function handleBlur(event) {
		// Only resume when focus actually leaves the toast.
		if (!event.currentTarget.contains(event.relatedTarget)) {
			onResume?.(toast.id);
		}
	}

	const content =
		typeof renderToast === "function" ? (
			renderToast({ toast, dismiss: () => onDismiss(toast.id) })
		) : (
			<div className="flex items-start gap-3">
				<span className={`mt-0.5 h-5 w-5 shrink-0 ${style.icon}`}>
					{ICONS[toast.kind] ?? ICONS.info}
				</span>

				<div className="min-w-0 flex-1">
					<p className={`font-semibold ${style.title}`}>
						{toast.message}
					</p>

					{toast.description && (
						<p className={`mt-1 text-sm ${style.description}`}>
							{toast.description}
						</p>
					)}
				</div>

				<button
					type="button"
					onClick={() => onDismiss(toast.id)}
					aria-label="Dismiss notification"
					className={`shrink-0 rounded-control p-1 transition ${style.close}`}
				>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="2"
						strokeLinecap="round"
						strokeLinejoin="round"
						className="h-4 w-4"
						aria-hidden="true"
					>
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>
		);

	return (
		<div
			role={role}
			aria-live={ariaLive}
			onMouseEnter={handleMouseEnter}
			onMouseLeave={handleMouseLeave}
			onFocus={handleFocus}
			onBlur={handleBlur}
			className={`pointer-events-auto rounded-card border px-4 py-3 shadow-card ${style.container}`}
		>
			{content}
		</div>
	);
}
```

```text
~\client\src\platform\identity\IdentityProvider.jsx
```

```jsx
import { useCallback, useEffect, useMemo, useState } from "react";

import IdentityContext from "./IdentityContext.jsx";

import identityService from "./identity.service.js";

import { sessionManager } from "../session/index.js";

import apiClient from "../api/apiClient.js";
import { refreshSession } from "../api/sessionRefresh.js";
import { isValidTheme } from "@/lib/utils.js";

import { useTheme } from "../theme/index.js";

/**
 * #### Why we are not implementing refresh yet
 * You have a refresh endpoint on the backend, but I recommend not implementing automatic token refresh in the IdentityProvider.
 *
 * Instead, it belongs to the HTTP infrastructure because every service (navigation, dashboard, configuration, future modules) relies on apiClient. A response interceptor can detect a 401, call /auth/refresh, update the SessionManager, and retry the original request transparently.
 *
 * Keeping refresh logic in the API client means the Identity layer remains focused on authentication workflows, while the networking layer handles token renewal. This separation matches the responsibilities you've established in the backend.
 */
export function IdentityProvider({ children }) {
	const [user, setUser] = useState(null);
	const [isLoading, setIsLoading] = useState(true);

	const [sessions, setSessions] = useState([]);
	const [isLoadingSessions, setIsLoadingSessions] = useState(false);
	const [sessionsError, setSessionsError] = useState(null);

	const [preferences, setPreferences] = useState(null);
	const [isLoadingPreferences, setIsLoadingPreferences] = useState(false);

	const { setTheme } = useTheme();

	const [presence, setPresence] = useState(null);
	const [isLoadingPresence, setIsLoadingPresence] = useState(false);

	const isAuthenticated = user !== null;

	/**
	 * Synchronizes the authenticated user with an updated user object
	 * returned by the backend.
	 *
	 * @param {object} updatedUser
	 * @returns {object} Updated user.
	 */
	const synchronizeUser = useCallback((updatedUser) => {
		if (
			!updatedUser ||
			typeof updatedUser !== "object" ||
			Array.isArray(updatedUser)
		) {
			throw new Error("The server returned an invalid user object.");
		}

		setUser((currentUser) =>
			currentUser ? { ...currentUser, ...updatedUser } : updatedUser,
		);

		return updatedUser;
	}, []);

	/**
	 * Synchronizes an account-specific value in both its dedicated
	 * provider state and the authenticated user object.
	 *
	 * @param {"preferences"|"presence"} key
	 * @param {object} value
	 */
	const synchronizeAccountState = useCallback((key, value) => {
		if (!value || typeof value !== "object" || Array.isArray(value)) {
			throw new Error(`The server returned invalid ${key} data.`);
		}

		if (key === "preferences") {
			setPreferences(value);
		}

		if (key === "presence") {
			setPresence(value);
		}

		setUser((currentUser) =>
			currentUser ? { ...currentUser, [key]: value } : currentUser,
		);

		return value;
	}, []);

	/**
	 * Retrieves the authenticated user's preferences.
	 *
	 * @returns {Promise<object>}
	 */
	const loadPreferences = useCallback(async () => {
		setIsLoadingPreferences(true);

		try {
			const result = await identityService.getPreferences();

			synchronizeAccountState("preferences", result);

			const savedTheme = result?.appearance?.theme;

			if (isValidTheme(savedTheme)) {
				setTheme(savedTheme);
			}

			return result;
		} finally {
			setIsLoadingPreferences(false);
		}
	}, [setTheme, synchronizeAccountState]);

	/**
	 * Retrieves the authenticated user's presence information.
	 *
	 * @returns {Promise<object>}
	 */
	const loadPresence = useCallback(async () => {
		setIsLoadingPresence(true);

		try {
			const result = await identityService.getPresence();

			return synchronizeAccountState("presence", result);
		} finally {
			setIsLoadingPresence(false);
		}
	}, [synchronizeAccountState]);

	const restoreSession = useCallback(async () => {
		setIsLoading(true);

		try {
			if (!sessionManager.hasAccessToken()) {
				if (!sessionManager.hasRefreshToken()) {
					setUser(null);

					setPreferences(null);
					setPresence(null);

					return;
				}

				/**
				 * Restore the access token using the existing refresh mechanism.
				 */
				await refreshSession(apiClient);
			}

			const currentUser = await identityService.me();

			setUser(currentUser);

			/**
			 * Preference loading must not invalidate an otherwise valid
			 * authenticated session if the preferences request fails.
			 */
			await Promise.all([
				loadPreferences().catch(() => null),
				loadPresence().catch(() => null),
			]);
		} catch (error) {
			const status = error?.status ?? error?.response?.status;

			/**
			 * Clear credentials only when the server explicitly rejects
			 * the session.
			 */
			if (status === 401 || status === 403) {
				sessionManager.clearSession();
			}

			setUser(null);

			setPreferences(null);
			setPresence(null);
		} finally {
			setIsLoading(false);
		}
	}, [loadPreferences, loadPresence]);

	useEffect(() => {
		restoreSession();
	}, [restoreSession]);

	useEffect(() => {
		return sessionManager.subscribe((event) => {
			if (event.type === "session:cleared") {
				setUser(null);
				setSessions([]);
				setSessionsError(null);

				setPreferences(null);
				setPresence(null);
			}
		});
	}, []);

	/**
	|--------------------------------------------------
	| Authentication
	|--------------------------------------------------
	*/

	/**
	 * Establishes an authenticated session and retrieves its user profile.
	 *
	 * If any step fails after authentication begins, the local session is
	 * cleared to prevent tokens from remaining without a confirmed user.
	 *
	 * @param {object} result - Authentication response data.
	 * @returns {Promise<object>} The authenticated user's profile.
	 */
	const completeAuthentication = useCallback(
		async (result) => {
			try {
				setUser(null);

				setPreferences(null);
				setPresence(null);

				sessionManager.saveSession({
					accessToken: result.accessToken,
					refreshToken: result.refreshToken,
				});

				const authenticatedUser = await identityService.me();

				setUser(authenticatedUser);

				/**
				 * Load persisted preferences after authentication.
				 * A preference-loading failure should not invalidate login.
				 */
				await Promise.all([
					loadPreferences().catch(() => null),
					loadPresence().catch(() => null),
				]);

				return authenticatedUser;
			} catch (error) {
				sessionManager.clearSession();

				setUser(null);

				setPreferences(null);
				setPresence(null);

				throw error;
			} finally {
				setIsLoading(false);
			}
		},
		[loadPreferences, loadPresence],
	);

	/**
	 * Authenticates an existing user.
	 *
	 * @param {object} credentials - Login credentials.
	 * @returns {Promise<object>} The authenticated user's profile.
	 */
	const login = useCallback(
		async (credentials) => {
			const result = await identityService.login(credentials);

			return completeAuthentication(result);
		},
		[completeAuthentication],
	);

	/**
	 * Registers a new user and establishes an authenticated session.
	 *
	 * @param {object} command - Registration details.
	 * @returns {Promise<object>} The registered user's profile.
	 */
	const register = useCallback(
		async (command) => {
			const result = await identityService.register(command);

			return completeAuthentication(result);
		},
		[completeAuthentication],
	);

	const logout = useCallback(async () => {
		try {
			if (sessionManager.hasRefreshToken()) {
				await identityService.logout(sessionManager.getRefreshToken());
			}
		} finally {
			sessionManager.clearSession();
			setUser(null);
			setSessions([]);
			setSessionsError(null);

			setPreferences(null);
			setPresence(null);
		}
	}, []);

	/**
	|--------------------------------------------------
	| Profile management
	|--------------------------------------------------
	*/

	/**
	 * Updates the authenticated user's profile.
	 *
	 * @param {object} command
	 * @returns {Promise<object>}
	 */
	const updateProfile = useCallback(
		async (command) => {
			const updatedUser = await identityService.updateProfile(command);

			return synchronizeUser(updatedUser);
		},
		[synchronizeUser],
	);

	/**
	|--------------------------------------------------
	| Avatar management
	|--------------------------------------------------
	*/

	/**
	 * Uploads a new avatar for the authenticated user.
	 *
	 * @param {File} file
	 * @returns {Promise<object>}
	 */
	const uploadAvatar = useCallback(
		async (file) => {
			const updatedUser = await identityService.uploadAvatar(file);

			return synchronizeUser(updatedUser);
		},
		[synchronizeUser],
	);

	/**
	 * Sets an external avatar URL for the authenticated user.
	 *
	 * @param {string} url
	 * @returns {Promise<object>}
	 */
	const updateAvatarUrl = useCallback(
		async (url) => {
			const updatedUser = await identityService.updateAvatarUrl(url);

			return synchronizeUser(updatedUser);
		},
		[synchronizeUser],
	);

	/**
	 * Removes the authenticated user's avatar.
	 *
	 * @returns {Promise<object>}
	 */
	const removeAvatar = useCallback(async () => {
		const updatedUser = await identityService.removeAvatar();

		return synchronizeUser(updatedUser);
	}, [synchronizeUser]);

	/**
	|--------------------------------------------------
	| Preferences management
	|--------------------------------------------------
	*/

	/**
	 * Updates the authenticated user's preferences.
	 *
	 * @param {object} command
	 * @returns {Promise<object>}
	 */
	const updatePreferences = useCallback(
		async (command) => {
			const result = await identityService.updatePreferences(command);

			synchronizeAccountState("preferences", result);

			const savedTheme = result?.appearance?.theme;

			if (isValidTheme(savedTheme)) {
				setTheme(savedTheme);
			}

			return result;
		},
		[setTheme, synchronizeAccountState],
	);

	/**
	|--------------------------------------------------
	| Presence management
	|--------------------------------------------------
	*/

	/**
	 * Updates the authenticated user's presence information.
	 *
	 * @param {object} command
	 * @returns {Promise<object>}
	 */
	const updatePresence = useCallback(
		async (command) => {
			const result = await identityService.updatePresence(command);

			return synchronizeAccountState("presence", result);
		},
		[synchronizeAccountState],
	);

	/**
	|--------------------------------------------------
	| Session management
	|--------------------------------------------------
	*/

	/**
	 * Retrieves the authenticated user's active sessions.
	 *
	 * @returns {Promise<Array<object>|null>}
	 */
	const loadSessions = useCallback(async () => {
		setIsLoadingSessions(true);
		setSessionsError(null);

		try {
			const result = await identityService.sessions();

			setSessions(result);

			return result;
		} catch (error) {
			setSessionsError(error);

			return null;
		} finally {
			setIsLoadingSessions(false);
		}
	}, []);

	/**
	 * Revokes a specific session and refreshes the session collection.
	 *
	 * @param {string} sessionId
	 * @returns {Promise<void>}
	 */
	const revokeSession = useCallback(
		async (sessionId) => {
			const targetSession = sessions.find(
				(session) => session.id === sessionId,
			);

			if (targetSession?.current) {
				throw new Error(
					"The current session cannot be revoked through this operation.",
				);
			}

			await identityService.revokeSession(sessionId);

			await loadSessions();
		},
		[sessions, loadSessions],
	);

	/**
	 * Revokes all active sessions except the current session.
	 *
	 * @returns {Promise<void>}
	 */
	const revokeOtherSessions = useCallback(async () => {
		await identityService.revokeOtherSessions();

		await loadSessions();
	}, [loadSessions]);

	/**
	|--------------------------------------------------
	| Context value
	|--------------------------------------------------
	*/

	const value = useMemo(
		() => ({
			user,
			isLoading,
			isAuthenticated,

			sessions,
			isLoadingSessions,
			sessionsError,

			preferences,
			isLoadingPreferences,

			presence,
			isLoadingPresence,

			login,
			register,
			logout,
			restoreSession,

			updateProfile,

			uploadAvatar,
			updateAvatarUrl,
			removeAvatar,

			loadPreferences,
			updatePreferences,

			loadPresence,
			updatePresence,

			loadSessions,
			revokeSession,
			revokeOtherSessions,
		}),
		[
			user,
			isLoading,
			isAuthenticated,
			sessions,
			isLoadingSessions,
			sessionsError,
			preferences,
			isLoadingPreferences,
			presence,
			isLoadingPresence,
			login,
			register,
			logout,
			restoreSession,
			updateProfile,
			uploadAvatar,
			updateAvatarUrl,
			removeAvatar,
			loadPreferences,
			updatePreferences,
			loadPresence,
			updatePresence,
			loadSessions,
			revokeSession,
			revokeOtherSessions,
		],
	);

	return (
		<IdentityContext.Provider value={value}>
			{children}
		</IdentityContext.Provider>
	);
}
```

```text
~\client\src\platform\api\apiClient.js
```

```js
import axios from "axios";

import { env } from "../../app/index.js";

import {
	registerAuthInterceptor,
	registerResponseInterceptor,
} from "./interceptors/index.js";

import { normalizeApiError } from "./apiError.js";

const DEFAULT_TIMEOUT_MS = 60_000;

const API_PREFIX = "/api/v1";

const apiClient = axios.create({
	baseURL: `${env.apiBaseUrl.replace(/\/+$/, "")}${API_PREFIX}`,

	timeout: DEFAULT_TIMEOUT_MS,

	headers: {
		Accept: "application/json",
		/**
		|--------------------------------------------------
		|
		| "Content-Type": "application/json",
		|
		| This establishes JSON as the default content type. 
		| When sending FormData, we need to ensure Axios does 
		| not retain that JSON header. Therefore, GPT - 
		| recommend removing it and allowing Axios to determine 
		| it from the request body.
		|--------------------------------------------------
		*/
	},

	responseType: "json",

	/**
	 * silentJSONParsing: false makes malformed JSON responses
	 * easier to detect rather than silently accepting them as
	 * ordinary strings.
	 */
	transitional: {
		silentJSONParsing: false,
	},
});

registerAuthInterceptor(apiClient);

registerResponseInterceptor(apiClient);

/**
 * Normalize errors after the authentication response interceptor
 * has had an opportunity to refresh the session and retry a request.
 *
 * This keeps authentication concerns separate from the API's
 * application-facing error interface.
 */
apiClient.interceptors.response.use(
	(response) => response,

	(error) => Promise.reject(normalizeApiError(error)),
);

export default apiClient;
```

```text
~\client\src\app\router\AppRouter.jsx
```

```jsx
import { BrowserRouter } from "react-router-dom";
import RouterConfiguration from "./RouteConfiguration.jsx";
import ScrollToTop from "@/components/custom/layout/ScrollToTop.jsx";

export function AppRouter() {
	return (
		<BrowserRouter>
			<ScrollToTop />
			<RouterConfiguration />
		</BrowserRouter>
	);
}
```

```text
~\client\src\app\router\RouteConfiguration.jsx
```

```jsx
import { Navigate, useRoutes } from "react-router-dom";
import {
	authenticatedIdentityRoutes,
	gatewayRoutes,
	publicIdentityRoutes,
} from "../../modules/index.js";
import { AuthenticatedRoute, PublicOnlyRoute } from "../../platform/index.js";
import { labRoutes } from "@/modules/administration/index.js";
import {
	MarketingLayout,
	WorkspaceLayout,
} from "@/components/ui/Layouts/index.js";
import workspaceRoutes from "@/modules/workspace/routes/workspace.routes.jsx";

/**
 * React Query will manage asynchronous query states,
 * but it does not replace route-level error handling.
 *
 * When we implement the routes, React Router's errorElement
 * or equivalent route error-boundary mechanism can handle
 * unexpected route errors. Expected API failures should remain
 * within the relevant page so that users can retry without
 * losing their context.
 */

function ApplicationRoutes() {
	return useRoutes([
		{
			element: <MarketingLayout />,
			children: [
				...gatewayRoutes,
				{
					element: <PublicOnlyRoute />,
					children: publicIdentityRoutes,
				},
			],
		},
		{
			element: <AuthenticatedRoute />,
			children: [
				{
					element: <WorkspaceLayout />,
					children: [
						...workspaceRoutes,
						...authenticatedIdentityRoutes,
					],
				},
				...labRoutes, // Dev testing interface
			],
		},
		{
			path: "*",
			element: <Navigate to="/" replace />,
		},
	]);
}

export default function RouterConfiguration() {
	return <ApplicationRoutes />;
}
```

```text
~\client\src\components\ui\Layouts\WorkspaceLayout.jsx
```

```jsx
import { Outlet } from "react-router-dom";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import WorkspaceSidebar from "@/components/custom/workspace/WorkspaceSidebar.jsx";
import WorkspaceTopBar from "@/components/custom/workspace/WorkspaceTopBar.jsx";

/**
 * Authenticated shell: collapsible sidebar + slim top bar.
 * No marketing header, no footer. Pages keep rendering their own <Container>.
 */
export default function WorkspaceLayout() {
	return (
		<SidebarProvider>
			<WorkspaceSidebar />

			<SidebarInset>
				<WorkspaceTopBar />

				<div
					id="main-content"
					className="flex flex-1 flex-col gap-4 p-4 pt-0"
				>
					<Outlet />
				</div>
			</SidebarInset>
		</SidebarProvider>
	);
}
```

```text
~\client\src\components\custom\workspace\WorkspaceSidebar.jsx
```

```jsx
import { Link, useLocation } from "react-router-dom";
import {
	ArrowRightIcon,
	ChevronRightIcon,
	FolderIcon,
	GalleryHorizontal,
	Library,
	MoreHorizontalIcon,
	PlantPot,
	Plus,
	RobotArmIcon,
	TerminalSquareIcon,
	Trash2Icon,
} from "lucide-react";

import { platform } from "@/lib/index.js";

import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuAction,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarMenuSub,
	SidebarMenuSubButton,
	SidebarMenuSubItem,
	SidebarRail,
	useSidebar,
} from "@/components/ui/sidebar";
import WorkspaceUserMenu from "./WorkspaceUserMenu.jsx";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible.jsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.jsx";
import { BrandMark } from "@/components/custom/index.js";
import { Text } from "@/components/ui/typography/Text.jsx";

const data = {
	navMain: [
		{
			title: "Playground",
			url: "#",
			icon: <TerminalSquareIcon />,
			isActive: true,
			items: [
				/**
				 * Add Community / Museum here once their routes exist.
				 * (Right now they fall through to the catch-all redirect.)
				 */
				{
					title: "New ideation",
					url: "/create",
					icon: <Plus />,
				},
				{
					title: "Library",
					url: "/library",
					icon: <Library />,
				},
			],
		},
	],
	// Sample data
	ideations: [
		{
			name: "Vertical Bottle Garden Planter",
			icon: <PlantPot />,
			generationId: "862bfa95-cb61-4e00-a85d-ae4bce67ddd8",
		},
		{
			name: "Bottle-Wood Desk Organizer",
			icon: <GalleryHorizontal />,
			generationId: "edc2474c-6e04-4296-89d0-8a2c636cb62a",
		},
		{
			name: "Alphie Solar Garden Beacon",
			icon: <RobotArmIcon />,
			generationId: "d7b4ef98-30bb-4d06-91d4-6e3f13137d69",
		},
	],
};

export default function WorkspaceSidebar(props) {
	const { pathname } = useLocation();
	const { isMobile } = useSidebar();

	return (
		<Sidebar collapsible="icon" {...props}>
			<SidebarHeader>
				<SidebarMenu>
					<SidebarMenuItem>
						<SidebarMenuButton
							size="lg"
							tooltip={platform.name}
							render={
								<Link
									to="/"
									aria-label={`${platform.name} home`}
								/>
							}
						>
							<BrandMark />
							<span className="font-heading text-lg font-extrabold tracking-tight">
								{platform.name}
							</span>
						</SidebarMenuButton>
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarHeader>

			<SidebarContent>
				<SidebarGroup>
					<SidebarGroupLabel>Platform</SidebarGroupLabel>
					<SidebarMenu>
						{data.navMain.map((item) => (
							<Collapsible
								key={item.title}
								defaultOpen={item.isActive}
								className="group/collapsible"
								render={<SidebarMenuItem />}
							>
								<CollapsibleTrigger
									render={
										<SidebarMenuButton
											tooltip={item.title}
										/>
									}
								>
									{item.icon}
									<span>{item.title}</span>
									<ChevronRightIcon className="ml-auto transition-transform duration-200 group-data-open/collapsible:rotate-90" />
								</CollapsibleTrigger>
								<CollapsibleContent>
									<SidebarMenuSub>
										{item.items?.map((subItem) => (
											<SidebarMenuSubItem
												key={subItem.title}
											>
												<SidebarMenuSubButton
													isActive={
														pathname === subItem.url
													}
													render={
														<Link
															to={subItem.url}
														/>
													}
												>
													{subItem.icon}
													<span>{subItem.title}</span>
												</SidebarMenuSubButton>
											</SidebarMenuSubItem>
										))}
									</SidebarMenuSub>
								</CollapsibleContent>
							</Collapsible>
						))}
					</SidebarMenu>
				</SidebarGroup>

				{/* Hidden when collapsed to icons */}
				<SidebarGroup className="group-data-[collapsible=icon]:hidden">
					<SidebarGroupLabel>Recent</SidebarGroupLabel>
					{data.ideations.length === 0 ? (
						<Text>Your ideations will appear here.</Text>
					) : (
						<SidebarMenu>
							{data.ideations.map((item) => {
								const to = `/ideas/${encodeURIComponent(item.generationId)}`;

								return (
									<SidebarMenuItem key={item.generationId}>
										<SidebarMenuButton
											isActive={pathname === to}
											render={<Link to={to} />}
										>
											{item.icon}
											<span className="truncate">
												{item.name}
											</span>
										</SidebarMenuButton>
										<DropdownMenu>
											<DropdownMenuTrigger
												render={
													<SidebarMenuAction
														showOnHover
														className="aria-expanded:bg-muted"
													/>
												}
											>
												<MoreHorizontalIcon />
												<span className="sr-only">
													More
												</span>
											</DropdownMenuTrigger>
											<DropdownMenuContent
												className="w-fit"
												side={
													isMobile
														? "bottom"
														: "right"
												}
												align={
													isMobile ? "end" : "start"
												}
											>
												<DropdownMenuItem>
													<FolderIcon />
													<span>View Ideation</span>
												</DropdownMenuItem>
												<DropdownMenuItem disabled>
													<ArrowRightIcon />
													<span>Share Ideation</span>
												</DropdownMenuItem>
												<DropdownMenuSeparator />
												<DropdownMenuItem variant="destructive">
													<Trash2Icon />
													<span>Delete Ideation</span>
												</DropdownMenuItem>
											</DropdownMenuContent>
										</DropdownMenu>
									</SidebarMenuItem>
								);
							})}
							<SidebarMenuItem>
								<SidebarMenuButton className="text-sidebar-foreground/70">
									<MoreHorizontalIcon className="text-sidebar-foreground/70" />
									<span>More</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
						</SidebarMenu>
					)}
				</SidebarGroup>
			</SidebarContent>

			<SidebarFooter>
				<WorkspaceUserMenu />
			</SidebarFooter>

			<SidebarRail />
		</Sidebar>
	);
}
```

```text
~\client\src\components\custom\workspace\WorkspaceTopBar.jsx
```

```jsx
import { Fragment } from "react";
import { Link, useLocation } from "react-router-dom";

import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

const ACCOUNT = { label: "Account", to: "/account/profile" };

function getCrumbs(pathname) {
	if (pathname === "/create") return [{ label: "New ideation" }];
	if (pathname.startsWith("/ideas/"))
		return [{ label: "Library", to: "/library" }, { label: "Ideation" }];
	if (pathname === "/library") return [{ label: "Library" }];
	if (pathname === "/account/profile") return [ACCOUNT, { label: "Profile" }];
	if (pathname === "/account/settings/security")
		return [ACCOUNT, { label: "Security" }];
	if (pathname.startsWith("/account/settings"))
		return [ACCOUNT, { label: "Settings" }];
	return [{ label: "Workspace" }];
}

export default function WorkspaceTopBar() {
	const { pathname } = useLocation();
	const crumbs = getCrumbs(pathname);

	return (
		<header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
			<div className="flex items-center gap-2 px-5">
				<SidebarTrigger className="-ml-1" />
				<Separator
					orientation="vertical"
					className="mr-2 data-[orientation=vertical]:h-4"
				/>

				<Breadcrumb>
					<BreadcrumbList>
						{crumbs.map((crumb, index) => {
							const isLast = index === crumbs.length - 1;
							return (
								<Fragment key={crumb.label}>
									<BreadcrumbItem className="hidden md:block">
										{isLast || !crumb.to ? (
											<BreadcrumbPage>
												{crumb.label}
											</BreadcrumbPage>
										) : (
											<BreadcrumbLink
												render={<Link to={crumb.to} />}
											>
												{crumb.label}
											</BreadcrumbLink>
										)}
									</BreadcrumbItem>
									{!isLast && (
										<BreadcrumbSeparator className="hidden md:block" />
									)}
								</Fragment>
							);
						})}
					</BreadcrumbList>
				</Breadcrumb>
			</div>
		</header>
	);
}
```

```text
~\client\src\modules\workspace\routes\workspace.routes.jsx
```

```jsx
import { HomePage, IdeasPage, LibraryPage } from "../pages/index.js";

const workspaceRoutes = [
	{
		path: "/create",
		element: <HomePage />,
	},
	{
		path: "/ideas/:generationId",
		element: <IdeasPage />,
	},
	{
		path: "/library",
		element: <LibraryPage />,
	},
];

export default workspaceRoutes;
```

```text
~\client\src\modules\workspace\pages\IdeasPage.jsx
```

```jsx
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { getIdeation } from "../services/index.js";
import {
	Heading,
	Loader,
	MetaDataInsert,
	Section,
} from "../../../lib/index.js";
import { Text } from "@/components/ui/typography/Text.jsx";
import { Container } from "@/components/ui/Layouts/container/index.js";
import { Button } from "@/components/ui/button.jsx";

const UUID_PATTERN =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function formatLabel(value = "") {
	return value
		.toLowerCase()
		.split("_")
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(" ");
}

function MaterialsList({ title, materials }) {
	return (
		<div>
			<h4 className="font-semibold">{title}</h4>

			{materials.length === 0 ? (
				<Text className="mt-2">None specified.</Text>
			) : (
				<ul className="mt-2 space-y-2">
					{materials.map((material, index) => (
						<li
							key={`${material.name}-${index}`}
							className="text-sm"
						>
							<span className="font-medium">{material.name}</span>
							{" — "}
							{material.quantity} {material.unit}
							{material.purpose ? ` · ${material.purpose}` : ""}
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

function ConceptCard({ concept, index }) {
	const availableMaterials = concept.billOfMaterials.filter(
		(material) => material.source === "AVAILABLE",
	);

	const additionalMaterials = concept.billOfMaterials.filter(
		(material) => material.source === "ADDITIONAL",
	);

	return (
		<article className="rounded-card border border-border bg-card text-card-foreground p-5 sm:p-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Text
					className="font-semibold uppercase tracking-wider"
					size="text-sm"
				>
					Concept {String(index + 1).padStart(2, "0")}
				</Text>

				<span className="rounded-full bg-sage px-3 py-1 text-xs font-semibold">
					{formatLabel(concept.type)}
				</span>
			</div>

			<Heading level={2} className="mt-4 text-xl">
				{concept.title}
			</Heading>

			<Text className="mt-3">{concept.summary}</Text>

			{concept.rationale && (
				<div className="mt-5">
					<Heading level={3}>Why this could work</Heading>
					<Text className="mt-1">{concept.rationale}</Text>
				</div>
			)}

			<div className="mt-5 grid gap-3 sm:grid-cols-2">
				<div className="rounded-control bg-canvas p-3">
					<Text
						className="font-semibold uppercase tracking-wider"
						size="text-xs"
					>
						Feasibility
					</Text>
					<Text className="mt-1 font-semibold">
						{formatLabel(concept.feasibility.level)}
					</Text>
					<Text className="mt-1">
						{concept.feasibility.rationale}
					</Text>
				</div>

				<div className="rounded-control bg-canvas p-3">
					<Text className="text-xs font-semibold uppercase tracking-wider text-muted">
						Complexity
					</Text>
					<Text className="mt-1 font-semibold">
						{formatLabel(concept.complexity)}
					</Text>
				</div>
			</div>

			<div className="mt-6 space-y-5">
				<MaterialsList
					title="Available materials"
					materials={availableMaterials}
				/>

				<MaterialsList
					title="Additional materials needed"
					materials={additionalMaterials}
				/>
			</div>

			<div className="mt-6 border-t border-border pt-5">
				<Heading level={3}>Build plan</Heading>

				<Text className="mt-2">
					<span className="font-medium">Tools:</span>{" "}
					{concept.buildPlan.tools.join(", ")}
				</Text>

				<ol className="mt-4 list-decimal space-y-3 pl-5">
					{concept.buildPlan.steps
						.slice()
						.sort((a, b) => a.order - b.order)
						.map((step) => (
							<li key={step.order}>
								<Text className="font-medium">
									{step.title}
								</Text>
								<Text className="mt-1">{step.description}</Text>
							</li>
						))}
				</ol>
			</div>

			{concept.scientificPrinciples?.length > 0 && (
				<div className="mt-6">
					<Heading className="font-semibold">
						Scientific principles
					</Heading>
					<ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
						{concept.scientificPrinciples.map((principle) => (
							<li key={principle}>{principle}</li>
						))}
					</ul>
				</div>
			)}

			{concept.limitations?.length > 0 && (
				<div className="mt-6">
					<Heading className="font-semibold">Limitations</Heading>
					<ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
						{concept.limitations.map((limitation) => (
							<li key={limitation}>{limitation}</li>
						))}
					</ul>
				</div>
			)}

			{concept.safetyWarnings?.length > 0 && (
				<div className="mt-6 rounded-sm border border-primary bg-sage p-4">
					<h3 className="font-semibold">Safety considerations</h3>
					<ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
						{concept.safetyWarnings.map((warning) => (
							<li key={warning}>{warning}</li>
						))}
					</ul>
				</div>
			)}
		</article>
	);
}

export default function IdeasPage() {
	const { generationId } = useParams();

	const [ideation, setIdeation] = useState(null);
	const [error, setError] = useState(null);
	const [isLoading, setIsLoading] = useState(true);
	const [retryCount, setRetryCount] = useState(0);

	useEffect(() => {
		let isCurrentRequest = true;

		async function loadIdeation() {
			setIsLoading(true);
			setError(null);
			setIdeation(null);

			if (!UUID_PATTERN.test(generationId ?? "")) {
				setError({
					type: "invalid",
					message: "This generation link is not valid.",
				});
				setIsLoading(false);
				return;
			}

			try {
				const result = await getIdeation(generationId);

				if (isCurrentRequest) {
					setIdeation(result);
				}
			} catch (requestError) {
				if (!isCurrentRequest) {
					return;
				}

				if (
					requestError?.status === 404 ||
					requestError?.status === 400
				) {
					setError({
						type: "not-found",
						message:
							"We couldn't find a saved ideation for this link.",
					});
				} else {
					setError({
						type: "general",
						message:
							requestError?.message ??
							"We couldn't retrieve these ideas. Please try again.",
					});
				}
			} finally {
				if (isCurrentRequest) {
					setIsLoading(false);
				}
			}
		}

		loadIdeation();

		return () => {
			isCurrentRequest = false;
		};
	}, [generationId, retryCount]);

	return (
		<>
			<MetaDataInsert title={`Your ideas`} />

			<Container>
				<Section className="mt-8">
					<Heading level={2} className="mt-6">
						Your ideas
					</Heading>

					<Text className="mt-3 max-w-3xl">
						Compare the three approaches generated from your
						materials and constraints.
					</Text>
				</Section>

				{isLoading && (
					<Section className="mt-8" aria-live="polite">
						<Loader
							type="inline"
							msg="Retrieving your saved ideas..."
						/>
					</Section>
				)}

				{!isLoading && error && (
					<Section
						className="mt-8 rounded-xl border border-border bg-card text-card-foreground p-6"
						aria-live="polite"
					>
						<Heading level={2} className="text-xl">
							{error.type === "invalid"
								? "Invalid generation link"
								: error.type === "not-found"
									? "Ideas not found"
									: "Unable to load your ideas"}
						</Heading>

						<Text className="mt-3">{error.message}</Text>

						{error.type === "general" && (
							<Button
								type="button"
								variant="secondary"
								onClick={() =>
									setRetryCount((count) => count + 1)
								}
							>
								Try again
							</Button>
						)}
					</Section>
				)}

				{!isLoading && ideation && (
					<>
						<Section className="mt-8 rounded-card border border-border bg-card text-card-foreground p-5 sm:p-6">
							<Heading level={2} className="text-xl">
								Your starting point
							</Heading>

							<div className="mt-5">
								<h3 className="font-semibold">Materials</h3>
								<ul className="mt-2 space-y-2">
									{ideation.input.materials.map(
										(material, index) => (
											<li
												key={`${material.name}-${index}`}
												className="text-sm"
											>
												<span className="font-medium">
													{material.name}
												</span>
												{" — "}
												{material.quantity}{" "}
												{material.unit}
												{" · "}
												{material.condition}
											</li>
										),
									)}
								</ul>
							</div>

							{Object.keys(ideation.input.constraints ?? {})
								.length > 0 && (
								<div className="mt-6">
									<h3 className="font-semibold">
										Constraints and preferences
									</h3>

									<dl className="mt-2 grid gap-3 sm:grid-cols-2">
										{Object.entries(
											ideation.input.constraints,
										).map(([key, value]) => (
											<div key={key}>
												<dt className="text-sm font-semibold">
													{formatLabel(key)}
												</dt>
												<dd className="text-sm text-muted-foreground">
													{formatLabel(String(value))}
												</dd>
											</div>
										))}
									</dl>
								</div>
							)}
						</Section>

						<Section className="mt-10">
							<Heading level={2}>
								Compare your three concepts
							</Heading>

							<Text className="mt-2">
								Each concept takes a different approach. Review
								feasibility, complexity, materials, and safety
								before deciding what to build.
							</Text>

							<div className="mt-6 grid gap-6">
								{ideation.concepts.map((concept, index) => (
									<ConceptCard
										key={concept.id}
										concept={concept}
										index={index}
									/>
								))}
							</div>
						</Section>
					</>
				)}
			</Container>
		</>
	);
}
```

```text
~\client\src\modules\workspace\services\ideation.api.js
```

```js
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
```

```text
~\client\src\platform\api\request.service.js
```

```js
import apiClient from "./apiClient.js";

class RequestService {
	async get(url, config = {}) {
		const response = await apiClient.get(url, config);

		return response.data;
	}

	async post(url, body = {}, config = {}) {
		const response = await apiClient.post(url, body, config);

		return response.data;
	}

	async put(url, body = {}, config = {}) {
		const response = await apiClient.put(url, body, config);

		return response.data;
	}

	async patch(url, body = {}, config = {}) {
		const response = await apiClient.patch(url, body, config);

		return response.data;
	}

	async delete(url, config = {}) {
		const response = await apiClient.delete(url, config);

		return response.data;
	}
}

export default new RequestService();
```

```text
~\client\src\modules\workspace\pages\LibraryPage.jsx
```

```jsx
import { Link } from "react-router-dom";

import { Heading, MetaDataInsert, platform } from "@/lib/index.js";
import { Container } from "@/components/ui/Layouts/container/index.js";
import { Text } from "@/components/ui/typography/Text.jsx";
import { useRecentIdeations } from "@/hooks/useRecentIdeations";

/**
 * #### We should distinguish these two concepts:
 *
 * - Generation: the original output produced by the
 * ideation engine.
 * - Workspace resource: an item the user organizes,
 * saves, archives or otherwise manages.
 *
 * We should not introduce a separate workspace collection
 * prematurely. First, establish what the Library actually
 * needs beyond the existing ideation records.
 *
 * The Library should not simply duplicate the entire
 * Ideation collection.
 */

/**
 * Phase 2: empty state only.
 * Phase 4: fetch GET /ideations with React Query and render the list here.
 */
export default function LibraryPage() {
	const { ideations } = useRecentIdeations(); // Dummy

	return (
		<>
			<MetaDataInsert title="Library" />

			<Container>
				<Heading level={2}>Library</Heading>

				{ideations.length === 0 && (
					<div className="mt-8 rounded-xl border border-dashed border-border p-10 text-center">
						<Heading level={2} className="text-xl">
							No ideations yet
						</Heading>
						<Text className="mx-auto mt-2 max-w-md text-muted-foreground">
							List the materials you have and what you want to
							make. Your generated ideas are saved here.
						</Text>
						<Link
							to="/create"
							className="mt-6 inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 py-3 font-semibold text-primary-foreground transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
						>
							Start an ideation
						</Link>
					</div>
				)}
			</Container>
		</>
	);
}
```

```text
~\client\src\hooks\useRecentIdeations.js
```

```js
/**
 * PHASE 2 STUB. Phase 4 replaces this with a React Query call to
 * GET /ideations (limit 8) and invalidates it after createIdeation.
 *
 * Expected item shape: { generationId: string, title: string }
 */
export function useRecentIdeations() {
	return { ideations: [], isLoading: false };
}
```
