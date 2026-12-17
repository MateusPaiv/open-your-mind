CREATE TABLE `agendas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`url` text NOT NULL,
	`cor` text DEFAULT 'azul' NOT NULL,
	`ativa` integer DEFAULT true NOT NULL,
	`ultima_sincronizacao` text,
	`erro` text,
	`criado_em` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `eventos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`agenda_id` integer NOT NULL,
	`chave` text NOT NULL,
	`titulo` text NOT NULL,
	`inicio` text NOT NULL,
	`fim` text NOT NULL,
	`dia_inteiro` integer DEFAULT false NOT NULL,
	`local` text,
	`link_reuniao` text,
	`participantes` text DEFAULT '[]' NOT NULL,
	`recusado` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`agenda_id`) REFERENCES `agendas`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `eventos_inicio_idx` ON `eventos` (`inicio`);--> statement-breakpoint
CREATE INDEX `eventos_chave_idx` ON `eventos` (`agenda_id`,`chave`);--> statement-breakpoint
ALTER TABLE `reunioes` ADD `evento_chave` text;--> statement-breakpoint
ALTER TABLE `reunioes` ADD `participantes` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `reunioes` ADD `link_reuniao` text;