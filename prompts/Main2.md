```text
~\server\src\modules\identity\validators\updateAvatarUrlRequestSchema.js
```

```js
import { z } from "zod";

const updateAvatarUrlRequestSchema = z
	.object({
		url: z
			.string()
			.trim()
			.min(1, "Avatar URL is required.")
			.max(2048, "Avatar URL is too long.")
			.url("Please provide a valid avatar URL.")
			.refine(
				(value) => {
					try {
						const parsedUrl = new URL(value);

						return (
							parsedUrl.protocol === "https:" &&
							!parsedUrl.username &&
							!parsedUrl.password
						);
					} catch {
						/**
						 * new URL() can throw for malformed input. We should catch
						 * that exception inside the refinement so malformed URLs
						 * remain ordinary validation failures rather than becoming
						 * server error
						 */
						return false;
					}
				},
				{
					message:
						"Avatar URL must use HTTPS and must not contain credentials.",
				},
			),
	})
	.strict();

export default updateAvatarUrlRequestSchema;
```

.url(".."), the url part when i hover above it this is the information presented:

```text
Hint: '(params?: string | { abort?: boolean | undefined; pattern?: RegExp | undefined; hostname?: RegExp | undefined; protocol?: RegExp | undefined; normalize?: boolean | undefined; error?: string | ... 1 more ... | undefined; message?: string | undefined; } | undefined): ZodString' is deprecated.
schemas.d.cts(115, 9): The declaration was marked as deprecated here.

(method) ZodString.url(params?: string | {
 abort?: boolean | undefined;
 pattern?: RegExp | undefined;
 hostname?: RegExp | undefined;
 protocol?: RegExp | undefined;
 normalize?: boolean | undefined;
 error?: string | z.core.$ZodErrorMap<z.core.$ZodIssueInvalidStringFormat> | undefined;
 message?: string | undefined | undefined;
} | undefined): z.ZodString

@deprecated — Use z.url() instead.
```
