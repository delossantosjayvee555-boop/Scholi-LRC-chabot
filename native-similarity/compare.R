sets <- jsonlite::fromJSON(file("stdin"), simplifyVector = FALSE)
tokens <- lapply(sets, unlist, use.names = FALSE)
scores <- vapply(tokens[-1], function(reference) {
  textreuse::jaccard_similarity(tokens[[1]], reference)
}, numeric(1))
cat(jsonlite::toJSON(unname(scores), auto_unbox = FALSE, digits = 8))
