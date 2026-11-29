import { Text } from "@/components/ui/typography/Text";
import { cn, Heading } from "@/lib";

const SectionHeader = ({ label, desc, level = 3 }) => {
	let spaceLevel;

	if (level > 1 && level < 6) {
		spaceLevel = "space-y-" + level - 1;
	} else {
		spaceLevel = "space-y-2";
	}

	return (
		<div className={cn(spaceLevel)}>
			<Heading level={level}>{label}</Heading>

			{desc && <Text>{desc}</Text>}
		</div>
	);
};

export default SectionHeader;
