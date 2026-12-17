-- Índice de busca das notas (título + texto), ignorando acentos
CREATE VIRTUAL TABLE `notas_fts` USING fts5(
  `titulo`,
  `texto`,
  tokenize = 'unicode61 remove_diacritics 2'
);
