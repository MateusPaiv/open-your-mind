CREATE TABLE `falas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`reuniao_id` integer NOT NULL,
	`de` integer NOT NULL,
	`ate` integer NOT NULL,
	`locutor` integer NOT NULL,
	`texto` text NOT NULL,
	FOREIGN KEY (`reuniao_id`) REFERENCES `reunioes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `falas_reuniao_idx` ON `falas` (`reuniao_id`,`de`);--> statement-breakpoint
CREATE TABLE `reunioes_locutores` (
	`reuniao_id` integer NOT NULL,
	`numero` integer NOT NULL,
	`nome` text NOT NULL,
	PRIMARY KEY(`reuniao_id`, `numero`),
	FOREIGN KEY (`reuniao_id`) REFERENCES `reunioes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `reunioes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`titulo` text NOT NULL,
	`inicio` text NOT NULL,
	`duracao_seg` integer DEFAULT 0 NOT NULL,
	`pasta` text NOT NULL,
	`status` text DEFAULT 'gravando' NOT NULL,
	`progresso` integer DEFAULT 0 NOT NULL,
	`etapa` text,
	`erro` text,
	`nota_id` integer,
	`idiomas` text,
	`sem_som_do_sistema` integer DEFAULT false NOT NULL,
	`audio_excluido` integer DEFAULT false NOT NULL,
	`criado_em` text NOT NULL,
	`atualizado_em` text NOT NULL,
	FOREIGN KEY (`nota_id`) REFERENCES `notas`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `reunioes_inicio_idx` ON `reunioes` (`inicio`);