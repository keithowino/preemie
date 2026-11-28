We were covering Phase 9: Ownership enforcement roadmap

We began with Stage 1 — Ownership architecture and data modelling (covered)

and Stage 2 — Backend ideation ownership (covered)

- Introduced ownership into the Ideation model that now we have the following:

```text
~\server\src\app\app.js
```

```js
import express from "express";
import cookieParser from "cookie-parser";
import { cors, env } from "./config/index.js";
import routes from "./routes/api.js";
import { errorHandler, notFound, uploadErrorHandler } from "./lib/index.js";
import { requestMetadata } from "./lib/index.js";

const app = express();

/**
 * #### Express Setup
 * - Middleware order must be as follows
 * - Any other order leads to subtle bugs
 * #### The Thought is:
 * - (cors)Cross-origin validation
 * - (JSON Parser)Parse request body
 * - (Cookie Parser)Parse refresh/access cookies
 * - (Request Metadata)Build request context - (IP, User-Agent, etc.)
 * - (Routes)Controllers, Services, Audit Logging,..
 * - 404 Handler
 * - Global Error Handler(The global error handler must be last.)
 */

app.use(cors);

// app.use(express.json());
/**
 * The JSON parser will now reject oversized payloads
 * before the routes execute.
 */
app.use(
	express.json({
		limit: env.requestBodyLimit,
	}),
);

app.use(cookieParser());

app.use(requestMetadata);

app.use("/api/v1", routes);

app.use(notFound);

app.use(uploadErrorHandler);

app.use(errorHandler);

export default app;
```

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
		"generationId": "e1338d17-0736-494a-ad4b-b7919dc29cab",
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
				"id": "239f4041-d4e3-419a-b1a7-0618abd6adb3",
				"type": "REPURPOSE",
				"title": "Self-Watering Planter System",
				"summary": "Convert plastic bottles into a vertical self-watering planter system using wood scraps as a mounting frame.",
				"rationale": "Uses the plastic bottles as water reservoirs/soil containers and the wood as a structural rack, effectively repurposing waste into a functional garden tool.",
				"feasibility": {
					"level": "HIGH",
					"rationale": "The design uses simple mechanical assembly and gravity-fed water principles that are well-understood and easy to implement with basic tools."
				},
				"complexity": "LOW",
				"billOfMaterials": [
					{
						"name": "Plastic bottles",
						"quantity": 5,
						"unit": "pieces",
						"source": "AVAILABLE",
						"purpose": "Plant containers and water reservoirs"
					},
					{
						"name": "Scrap wood",
						"quantity": 4,
						"unit": "pieces",
						"source": "AVAILABLE",
						"purpose": "Structural frame"
					},
					{
						"name": "Nylon cord",
						"quantity": 2,
						"unit": "meters",
						"source": "ADDITIONAL",
						"purpose": "Suspension of bottles"
					}
				],
				"buildPlan": {
					"tools": [
						"Utility knife",
						"Drill with bits",
						"Hammer",
						"Nails"
					],
					"steps": [
						{
							"order": 1,
							"title": "Prepare bottles",
							"description": "Cut the top third off the bottles. Invert the top section into the base to create a reservoir."
						},
						{
							"order": 2,
							"title": "Construct frame",
							"description": "Nail the scrap wood pieces together to form a vertical ladder-like structure."
						},
						{
							"order": 3,
							"title": "Mounting",
							"description": "Drill holes in the bottle rims and tie them to the wood frame using nylon cord."
						}
					]
				},
				"scientificPrinciples": [
					"Capillary action for water distribution",
					"Gravity-fed irrigation"
				],
				"limitations": [
					"Requires regular monitoring to prevent algae growth in clear plastic",
					"Structural integrity depends on the quality of scrap wood"
				],
				"assumptions": [
					"The plastic bottles are of sufficient size to support plant roots",
					"The wood is strong enough to hold the weight of wet soil"
				],
				"safetyWarnings": [
					"Use caution when cutting plastic with utility knives to avoid slips and cuts",
					"Ensure the wood structure is stable and cannot tip over"
				],
				"tests": [
					"Pour 200ml of water into the reservoir to check for leaks and proper drainage into the soil section"
				]
			},
			{
				"id": "8ee18870-e80d-47cc-b3f2-91920ba75e0f",
				"type": "IMPROVEMENT",
				"title": "Reinforced Modular Storage Rack",
				"summary": "Improve basic wood scrap storage by using plastic bottle caps and bases as non-slip feet and dividers for a modular organization system.",
				"rationale": "Standard scrap wood shelving often lacks stability on smooth surfaces; using plastic components adds friction and organizational compartments.",
				"feasibility": {
					"level": "HIGH",
					"rationale": "Simple adhesive attachment of plastic components provides a measurable improvement in functionality with minimal effort."
				},
				"complexity": "LOW",
				"billOfMaterials": [
					{
						"name": "Scrap wood",
						"quantity": 4,
						"unit": "pieces",
						"source": "AVAILABLE",
						"purpose": "Shelving material"
					},
					{
						"name": "Plastic bottle caps",
						"quantity": 10,
						"unit": "pieces",
						"source": "AVAILABLE",
						"purpose": "Non-slip feet and storage dividers"
					},
					{
						"name": "Construction adhesive",
						"quantity": 1,
						"unit": "tube",
						"source": "ADDITIONAL",
						"purpose": "Bonding plastic to wood"
					}
				],
				"buildPlan": {
					"tools": ["Sandpaper", "Glue gun or adhesive applicator"],
					"steps": [
						{
							"order": 1,
							"title": "Prep wood surfaces",
							"description": "Sand the contact areas of the wood to ensure adhesive bond."
						},
						{
							"order": 2,
							"title": "Attach base feet",
							"description": "Glue plastic caps to the bottom corners of the wood pieces to provide grip."
						},
						{
							"order": 3,
							"title": "Create dividers",
							"description": "Glue caps upright on the shelf surface to act as separators for small items."
						}
					]
				},
				"scientificPrinciples": [
					"Coefficient of friction of polymers",
					"Adhesion properties of synthetic resins"
				],
				"limitations": [
					"Adhesive bond may fail over time if wood is not properly sealed",
					"Limited load-bearing capacity"
				],
				"assumptions": [
					"The plastic caps are made of HDPE or PP which bond well with standard construction adhesives"
				],
				"safetyWarnings": [
					"Ensure adequate ventilation when using construction adhesives",
					"Avoid inhaling adhesive fumes during application"
				],
				"tests": [
					"Place the rack on a flat surface and apply horizontal force to check for sliding resistance"
				]
			},
			{
				"id": "6aee1444-4c85-4908-960c-b6cae01ec28e",
				"type": "NOVEL_INVENTION",
				"title": "Acoustic Smartphone Amplifier Stand",
				"summary": "A passive acoustic amplifier made from a hollowed wooden block and a plastic bottle bell to boost smartphone audio volume.",
				"rationale": "Combines the resonant properties of a wood enclosure with the flare of a plastic bottle to direct and amplify sound waves without electricity.",
				"feasibility": {
					"level": "MEDIUM",
					"rationale": "Requires careful positioning to ensure the sound waves are directed correctly into the bottle flare, which may require tuning."
				},
				"complexity": "MEDIUM",
				"billOfMaterials": [
					{
						"name": "Scrap wood",
						"quantity": 2,
						"unit": "pieces",
						"source": "AVAILABLE",
						"purpose": "Acoustic chamber base"
					},
					{
						"name": "Plastic bottle",
						"quantity": 1,
						"unit": "piece",
						"source": "AVAILABLE",
						"purpose": "Sound amplification horn"
					}
				],
				"buildPlan": {
					"tools": ["Hand saw", "Chisel", "Drill", "Tape"],
					"steps": [
						{
							"order": 1,
							"title": "Carve chamber",
							"description": "Chisel a groove in the wood pieces to hold the phone at an angle."
						},
						{
							"order": 2,
							"title": "Attach bottle flare",
							"description": "Cut the bottle neck and attach it to the wood so the phone speaker points into the opening."
						},
						{
							"order": 3,
							"title": "Tuning",
							"description": "Adjust the angle of the phone to maximize sound projection through the flare."
						}
					]
				},
				"scientificPrinciples": [
					"Acoustic impedance matching",
					"Waveguide theory"
				],
				"limitations": [
					"Audio quality will be heavily colored by the plastic material",
					"Requires precise alignment which may be difficult for beginners"
				],
				"assumptions": [
					"The smartphone speaker is located at the bottom of the device",
					"The wood is dense enough to provide a stable acoustic foundation"
				],
				"safetyWarnings": [
					"Use chisels with extreme caution to avoid hand injuries",
					"Ensure the phone is securely held to prevent it from falling"
				],
				"tests": [
					"Measure sound output levels with a decibel meter app at a fixed distance with and without the stand"
				]
			}
		],
		"_id": "6b08cae899a5634eea184e20",
		"createdAt": "2026-11-27T00:12:24.349Z",
		"updatedAt": "2026-11-27T00:12:24.349Z"
	}
}
```

```rest
### Retrieve generation

GET {{baseUrl}}/ideations/{{generationId}}
Authorization: Bearer {{accessToken}}
Accept: application/json
```

```json
{
	"success": true,
	"message": "Ideation retrieved successfully.",
	"data": {
		"_id": "6b08cae899a5634eea184e20",
		"generationId": "e1338d17-0736-494a-ad4b-b7919dc29cab",
		"input": {
			"materials": [...],
			"constraints": {...}
		},
		"concepts": [...],
		"createdAt": "2026-11-27T00:12:24.349Z",
		"updatedAt": "2026-11-27T00:12:24.349Z"
	}
}
```

```rest
### Retrieve generations

GET {{baseUrl}}/ideations
Authorization: Bearer {{accessToken}}
Accept: application/json
```

Response:

```json
{
	"success": true,
	"message": "Ideations retrieved successfully.",
	"data": {
		"items": [
			{
				"_id": "6b08cae899a5634eea184e20",
				"generationId": "e1338d17-0736-494a-ad4b-b7919dc29cab",
				"input": {
					"materials": [...],
					"constraints": {...}
				},
				"concepts": [...],
				"createdAt": "2026-11-27T00:12:24.349Z",
				"updatedAt": "2026-11-27T00:12:24.349Z"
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

next we handled Stage 3 — Backend account preferences

- Introduced persistent application preferences. We moved theme preference from local-only state into the account:

```text
~\server\src\modules\identity\routes\auth.routes.js
```

```js
import { Router } from "express";
import { accountController, authController } from "../controllers/index.js";
import authenticate from "../middleware/authenticate.js";
import {
	validateImageContent,
	uploadAvatar as parseAvatarUpload,
} from "../../../app/index.js";

const router = Router();

/** Public authentication routes */
router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);
// router.post("/forgot-password", authController.forgotPassword);

/** Auth */
router.use(authenticate);
// Existing account bootstrap endpoint
router.get("/me", authController.me);

/** Account profile */
// New account endpoints
router.patch("/me", accountController.updateProfile);

/** Account avatar */
router.put(
	"/me/avatar",
	parseAvatarUpload,
	validateImageContent,
	accountController.uploadAvatar,
);
router.patch("/me/avatar", accountController.updateAvatarUrl);
router.delete("/me/avatar", accountController.removeAvatar);

/** Account preferences */
router.get("/preferences", accountController.getPreferences);
router.patch("/preferences", accountController.updatePreferences);

/** Manual account presence */
router.get("/presence", accountController.getPresence);
router.patch("/presence", accountController.updatePresence);

/** Session mng. */
router.get("/sessions", authController.sessions);
router.delete("/sessions/:sessionId", authController.revokeSession);
router.delete("/sessions", authController.revokeOtherSessions);

export default router;
```

```rest
PATCH {{baseUrl}}/auth/preferences
Authorization: Bearer {{accessTokenA}}
Content-Type: application/json

{
    "appearance": {
        "theme": "light"
    }
}
```

Response:

```json
{
	"success": true,
	"message": "Preferences updated successfully.",
	"data": { "appearance": { "theme": "light" } }
}
```

```rest
### Get Account preferences

GET {{baseUrl}}/auth/preferences
Authorization: Bearer {{accessTokenA}}
```

Response:

```json
{
	"success": true,
	"message": "Preferences retrieved successfully.",
	"data": { "appearance": { "theme": "light" } }
}
```

- Introduced persistent presence/status.

```rest
### Set Account A presence to busy

PATCH {{baseUrl}}/auth/presence
Authorization: Bearer {{accessTokenA}}
Content-Type: application/json

{
    "status": "away"
}
```

Response:

```json
{
	"success": true,
	"message": "Presence updated successfully.",
	"data": { "status": "away" }
}
```

```rest
### Get Account presence

GET {{baseUrl}}/auth/presence
Authorization: Bearer {{accessTokenA}}
```

Response:

```json
{
	"success": true,
	"message": "Presence retrieved successfully.",
	"data": { "status": "away" }
}
```

```rest
GET {{baseUrl}}/auth/me
Authorization: Bearer {{accessTokenA}}
```

Response:

```json
{
	"success": true,
	"message": "Success",
	"data": {
		"user": {
			"id": "6ae0d958b42ea729c944078e",
			"firstName": "Keith",
			"lastName": "Owino",
			"email": "designsolutions1629@gmail.com",
			"phone": "+254768290857",
			"avatar": {
				"url": "https://res.cloudinary.com/{{secret}}/image/upload/{{secret}}/preemie/uploads/users/profile/avatar/{{secret}}/avatar-a9f0ff7c.jpg",
				"source": "UPLOAD",
				"storage": {
					"provider": "CLOUDINARY",
					"key": "preemie/uploads/users/profile/avatar/{{secret}}/avatar-a9f0ff7c"
				},
				"metadata": {
					"width": 320,
					"height": 240,
					"format": "jpg",
					"bytes": 1757
				}
			},
			"preferences": { "appearance": { "theme": "light" } },
			"presence": { "status": "away" }
		}
	}
}
```
