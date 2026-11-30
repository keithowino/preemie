import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
	ArrowRightIcon,
	ChevronRightIcon,
	FolderIcon,
	Library,
	MoreHorizontalIcon,
	Plus,
	TerminalSquareIcon,
	Trash2Icon,
} from "lucide-react";

import { Loader, platform } from "@/lib/index.js";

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
import { useRecentIdeations } from "@/hooks/useRecentIdeations.js";
import { useDeleteIdeation } from "@/hooks/useDeleteIdeation.js";
import { useNotify } from "@/platform/notifications/useNotify.js";

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogMedia,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog.jsx";

/**
 * Once i am confident with this component remove
 * - ~\src\components\app-sidebar.jsx
 * - ~\src\components\nav-main.jsx
 * - ~\src\components\nav-projects.jsx
 * - ~\src\components\nav-user.jsx
 */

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
};

export default function WorkspaceSidebar(props) {
	const { pathname } = useLocation();
	const { isMobile } = useSidebar();

	const { ideations, isLoading, isError } = useRecentIdeations();

	const navigate = useNavigate();
	const notify = useNotify();

	const [selectedIdeation, setSelectedIdeation] = useState(null);

	const deleteIdeationMutation = useDeleteIdeation();

	async function handleDeleteIdeation() {
		if (!selectedIdeation || deleteIdeationMutation.isPending) {
			return;
		}

		const { generationId, title } = selectedIdeation;

		try {
			await deleteIdeationMutation.mutateAsync(generationId);

			setSelectedIdeation(null);

			notify.success("Ideation deleted successfully.", {
				description: `"${title}" has been removed from your library.`,
			});

			// Leave the deleted generation's page if it is currently open.
			const deletedPath = `/ideas/${encodeURIComponent(generationId)}`;

			if (pathname === deletedPath) {
				navigate("/library", { replace: true });
			}
		} catch (error) {
			notify.error("Unable to delete ideation.", {
				description:
					error?.message || "Something went wrong. Please try again.",
			});
		}
	}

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

					<div className="text-center">
						{isLoading && ideations.length === 0 ? (
							<Loader msg="Loading recent ideations..." />
						) : isError && ideations.length === 0 ? (
							<Text>Unable to load recent ideations.</Text>
						) : ideations.length === 0 ? (
							<Text>Your ideations will appear here.</Text>
						) : (
							<SidebarMenu>
								{ideations.map((item) => {
									const to = `/ideas/${encodeURIComponent(item.generationId)}`;

									return (
										<SidebarMenuItem
											key={item.generationId}
										>
											<SidebarMenuButton
												isActive={pathname === to}
												render={<Link to={to} />}
											>
												<FolderIcon />
												<span
													className="truncate"
													title={item.title}
												>
													{item.title}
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
														isMobile
															? "end"
															: "start"
													}
												>
													<DropdownMenuItem
														onClick={() =>
															navigate(to)
														}
													>
														<FolderIcon />
														<span>
															View Ideation
														</span>
													</DropdownMenuItem>

													<DropdownMenuItem disabled>
														<ArrowRightIcon />
														<span>
															Share Ideation
														</span>
													</DropdownMenuItem>

													<DropdownMenuSeparator />

													<DropdownMenuItem
														variant="destructive"
														onClick={() =>
															setSelectedIdeation(
																item,
															)
														}
													>
														<Trash2Icon />
														<span>
															Delete Ideation
														</span>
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
					</div>
				</SidebarGroup>
				;
			</SidebarContent>

			<SidebarFooter>
				<WorkspaceUserMenu />
			</SidebarFooter>

			<SidebarRail />
			<AlertDialog
				open={Boolean(selectedIdeation)}
				onOpenChange={(open) => {
					if (!open && !deleteIdeationMutation.isPending) {
						setSelectedIdeation(null);
					}
				}}
			>
				<AlertDialogContent size="sm">
					<AlertDialogHeader>
						<AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive">
							<Trash2Icon />
						</AlertDialogMedia>

						<AlertDialogTitle>
							Delete this ideation?
						</AlertDialogTitle>

						<AlertDialogDescription>
							This will permanently delete{" "}
							<strong>{selectedIdeation?.title}</strong> and its
							generated concepts. This action cannot be undone.
						</AlertDialogDescription>
					</AlertDialogHeader>

					<AlertDialogFooter>
						<AlertDialogCancel
							disabled={deleteIdeationMutation.isPending}
						>
							Cancel
						</AlertDialogCancel>

						<AlertDialogAction
							variant="destructive"
							disabled={deleteIdeationMutation.isPending}
							onClick={handleDeleteIdeation}
						>
							{deleteIdeationMutation.isPending
								? "Deleting..."
								: "Delete Ideation"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</Sidebar>
	);
}
