```rest
### Upload an avatar

PUT {{baseUrl}}/auth/me/avatar
Authorization: Bearer {{accessTokenA}}
Content-Type: multipart/form-data; boundary=----PreemieAvatarBoundary

------PreemieAvatarBoundary
Content-Disposition: form-data; name="avatar"; filename="avatar.jpg"
Content-Type: image/jpeg

< ./test-assets/avatar.jpg
------PreemieAvatarBoundary--
```

Response:

```json
{
	"success": true,
	"message": "Avatar uploaded successfully.",
	"data": {
		"id": "6ae0d958b42ea729c944078e",
		"firstName": "Keith",
		"lastName": "Owino",
		"email": "designsolutions1629@gmail.com",
		"phone": "+254768290857",
		"avatar": {
			"url": "https://res.cloudinary.com/{{secret}}/image/upload/{{secret}}/preemie/uploads/users/profile/avatar/{{secret}}/avatar-3f0ec41e.jpg",
			"source": "UPLOAD",
			"storage": {
				"provider": "CLOUDINARY",
				"key": "preemie/uploads/users/profile/avatar/{{secret}}/avatar-3f0ec41e"
			},
			"metadata": {
				"width": 320,
				"height": 240,
				"format": "jpg",
				"bytes": 1757
			}
		},
		"preferences": { "appearance": { "theme": "dark" } },
		"presence": { "status": "busy" }
	}
}
```

```rest
### Set an external avatar URL

PATCH {{baseUrl}}/auth/me/avatar
Authorization: Bearer {{accessTokenA}}
Content-Type: application/json

{
    "url": "https://example.com/images/avatar.jpg"
}
```

Response:

```json
{
	"success": true,
	"message": "Avatar updated successfully.",
	"data": {
		"id": "6ae0d958b42ea729c944078e",
		"firstName": "Keith",
		"lastName": "Owino",
		"email": "designsolutions1629@gmail.com",
		"phone": "+254768290857",
		"avatar": {
			"url": "https://example.com/images/avatar.jpg",
			"source": "EXTERNAL",
			"storage": null,
			"metadata": null
		},
		"preferences": { "appearance": { "theme": "dark" } },
		"presence": { "status": "busy" }
	}
}
```

```rest
### Reject an HTTP avatar URL

PATCH {{baseUrl}}/auth/me/avatar
Authorization: Bearer {{accessTokenA}}
Content-Type: application/json

{
    "url": "http://example.com/images/avatar.jpg"
}
```

Response:

```json
{
	"success": false,
	"error": {
		"code": "VALIDATION_ERROR",
		"message": "Validation failed.",
		"details": [
			{
				"code": "custom",
				"path": ["url"],
				"message": "Avatar URL must use HTTPS and must not contain credentials."
			}
		]
	}
}
```

```rest
### Reject an invalid avatar URL

PATCH {{baseUrl}}/auth/me/avatar
Authorization: Bearer {{accessTokenA}}
Content-Type: application/json

{
    "url": "not-a-valid-url"
}
```

Response:

```json
{
	"success": false,
	"error": {
		"code": "VALIDATION_ERROR",
		"message": "Validation failed.",
		"details": [
			{
				"code": "invalid_format",
				"format": "url",
				"path": ["url"],
				"message": "Please provide a valid avatar URL."
			},
			{
				"code": "custom",
				"path": ["url"],
				"message": "Avatar URL must use HTTPS and must not contain credentials."
			}
		]
	}
}
```

```rest
### Remove the current avatar

DELETE {{baseUrl}}/auth/me/avatar
Authorization: Bearer {{accessTokenA}}
```

Response:

```json
{
	"success": true,
	"message": "Avatar removed successfully.",
	"data": {
		"id": "6ae0d958b42ea729c944078e",
		"firstName": "Keith",
		"lastName": "Owino",
		"email": "designsolutions1629@gmail.com",
		"phone": "+254768290857",
		"avatar": null,
		"preferences": { "appearance": { "theme": "dark" } },
		"presence": { "status": "busy" }
	}
}
```

The rest of the test including rejecting unexpected properties, rejecting an avatar upload without a file, rejecting an unsupported file type, rejecting a file whose contents are not an image, rejecting an unauthenticated avatar upload all passed.

---

We may proceed to Step 7 - Frontend integration

- Update account API methods
- Connect avatar upload and removal
- Connect external URL updates
- Synchronize authenticated user state
- Implement loading, error and success feedback
