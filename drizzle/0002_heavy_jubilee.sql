CREATE TABLE `knowledge_queries` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`user_id` text NOT NULL,
	`query` text NOT NULL,
	`answer` text NOT NULL,
	`citations` text DEFAULT '[]' NOT NULL,
	`model` text,
	`source` text DEFAULT 'panel' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "knowledge_queries_source_check" CHECK("knowledge_queries"."source" in ('panel', 'agent', 'mcp'))
);
--> statement-breakpoint
CREATE INDEX `knowledge_queries_project_created_idx` ON `knowledge_queries` (`project_id`,`created_at`);