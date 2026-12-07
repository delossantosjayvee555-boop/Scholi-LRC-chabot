# Enable Scholi’s server similarity comparison

Open **Writing & Academic Integrity → Text similarity review**. **Review in browser** uses the existing local checker. The **Optional server comparison** accepts a pasted reference, retrieved abstracts from the topic search, or both. The user presses **Send texts for server comparison** to transmit the material. If the worker is unconfigured, this action checks availability before sending any text.

## Deploy

1. Build the worker from the project root. The image build runs tests against the installed Python and R libraries. A successful build is required before enabling this feature.

   ```sh
   docker build -t scholi-similarity ./native-similarity
   ```

2. Generate a secret with `openssl rand -hex 32`. Store it in your host’s secret manager as `SCHOLI_SIMILARITY_WORKER_TOKEN`. Run the image on a container host that supports Python and R and exposes an HTTPS endpoint. It listens on the host-provided `PORT`, default 8080. Allow up to 45 seconds per request and set host resource and concurrency limits suitable for your school. The worker uses two synchronous processes by default.

3. On the Scholi web deployment, set `SCHOLI_SIMILARITY_WORKER_URL` to the worker’s HTTPS origin and `SCHOLI_SIMILARITY_WORKER_TOKEN` to the same secret. Redeploy Scholi. Keep the token in both servers’ environment settings. Align the use of school papers with your school’s approved hosting, logging, access and retention arrangements. Disable request-body recording at the proxy and host.

4. Open the Writing page. Paste the same sentence of at least five words in the draft and reference fields and choose the server comparison. Expect 100% five-word overlap and a 100/100 passage score. Change one word in a longer sentence to see the measures diverge. An unrelated reference can have zero shared word sequences. An unavailable worker produces an error with no score.

For local testing, export the same token into your shell and run:

```sh
docker run --rm -p 127.0.0.1:8080:8080 -e SCHOLI_SIMILARITY_WORKER_TOKEN scholi-similarity
```

Use `http://127.0.0.1:8080` as the worker URL in your local Scholi gateway. A cloud-hosted gateway needs an HTTPS origin reachable from that deployment. Remove the two settings and redeploy to disable the server option.

## Interpret a result

| Component | What it does in Scholi |
| --- | --- |
| [datasketch](https://ekzhu.com/datasketch/) | Creates a temporary MinHash/LSH index of reference passages using two-word sequences. Up to 32 distinct passage records are scored exhaustively. Larger sets use approximate retrieval and can miss matches. |
| [RapidFuzz](https://rapidfuzz.github.io/RapidFuzz/) | Scores candidate passages with `fuzz.ratio`. Each reference shows up to three normalized passage pairs scoring at least 80/100. Case and punctuation are normalized. |
| [textreuse](https://docs.ropensci.org/textreuse/reference/similarity-functions.html) | Computes Jaccard similarity for each complete draft/reference pair. A result of 25% means a quarter of the distinct five-word sequences across the two texts occur in both. |

The service compares the sources listed in that review. It keeps no persistent repository or index and sends no papers to Turnitin. Results are evidence for a human reviewer. Correct quotations, citations and standard phrases may match. Browser exclusion settings apply only to the browser review. The text download contains the server report and excerpts.

Each text needs five words and can contain up to 15,000 characters. Each request accepts up to 15 references and 60,000 characters total. The pasted reference is considered first. The report identifies the references checked and counts retrieved abstracts skipped for size or count. Only the public topic is sent to the literature indexes. Server scores use complete texts, while passage scoring considers sentence chunks of at least five words.
