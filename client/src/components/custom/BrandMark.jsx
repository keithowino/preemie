import React from "react";

const BrandMark = () => {
	return (
		<span
			aria-hidden="true"
			className="flex aspect-square size-8 items-center justify-center rounded-lg bg-secondary text-foreground"
		>
			<svg
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.8"
				strokeLinecap="round"
				strokeLinejoin="round"
				className="size-5"
			>
				<path d="M12 20v-8" />
				<path d="M12 13C5 13 4 7 4 4c6 0 10 3 8 9Z" />
				<path d="M12 16c0-5 3-8 8-8 0 4-2 8-8 8Z" />
			</svg>
		</span>
	);
};

export default BrandMark;
