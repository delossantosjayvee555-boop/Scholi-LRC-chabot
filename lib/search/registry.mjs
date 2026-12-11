/* ScholiNexus source registry. Machine-readable. `adapter`: implemented = code exists in this repo (lib/references.mjs, lib/tools.mjs) but is NOT live-verified in CI;
   link-only = curated link, no automated retrieval; planned = adapter not written yet; blocked = needs credentials/licence/permission.
   verifiedLive is false everywhere: no provider terms or endpoints were verified from the build environment (see TEST_REPORT.md). */
const ROWS = `openalex|OpenAlex|intl|api|implemented|https://docs.openalex.org/|Works, authors, topics, citations. Free allowance then metered; set OPENALEX_API_KEY if required.
crossref|Crossref|intl|api|implemented|https://www.crossref.org/documentation/retrieve-metadata/rest-api/|DOI metadata. Polite pool needs a contact email. Some abstracts are copyrighted.
doaj|DOAJ|intl|api|implemented|https://doaj.org/docs/api/|Open-access journals and articles. Metadata CC0; article licences vary.
datacite|DataCite|intl|api|implemented|https://support.datacite.org/docs/rest-api|Datasets, theses, software DOIs.
unpaywall|Unpaywall|intl|api|implemented|https://data.unpaywall.org/products/api|OA locations by DOI. Email required. Overlaps OpenAlex, so not an independent source.
openaire|OpenAIRE Graph|intl|api|planned|https://graph.openaire.eu/docs/apis/home/|Attribution and licence conditions apply.
core|CORE|intl|conditional|blocked|https://core.ac.uk/services/api|Needs an appropriate commercial service licence and key.
semanticscholar|Semantic Scholar|intl|conditional|blocked|https://www.semanticscholar.org/product/api|Verify API and dataset licence for commercial use.
zenodo|Zenodo|intl|api|implemented|https://developers.zenodo.org/|Record-specific access and licence.
base|BASE|intl|conditional|blocked|https://www.base-search.net/|Access arrangement must be verified.
eric|ERIC|intl|api|implemented|https://eric.ed.gov/?faq-searching_api=|Education research. Full-text access varies.
repec|RePEc|intl|harvest|planned|https://repec.org/|Economics; verify archive access.
ssrn|SSRN|intl|link|link-only|https://www.ssrn.com/|Mixed access; no automated retrieval.
socarxiv|SocArXiv|intl|api|planned|https://osf.io/preprints/socarxiv|Preprints; label as non-peer-reviewed.
elis|E-LIS|intl|harvest|planned|https://eprints.rclis.org/|Library and information science; verify OAI endpoint.
ifla|IFLA Repository|intl|link|link-only|https://repository.ifla.org/|Librarianship standards.
psycharchives|PsychArchives|intl|link|link-only|https://www.psycharchives.org/|Verify API and licence before automating.
osf|Open Science Framework|intl|api|planned|https://developer.osf.io/|Public records only.
arxiv|arXiv|intl|api|planned|https://info.arxiv.org/help/api/index.html|Preprints; respect rate rules.
biorxiv|bioRxiv|intl|api|planned|https://api.biorxiv.org/|Date/category feed, not free-text search. Preprints.
medrxiv|medRxiv|intl|api|planned|https://api.medrxiv.org/|Health preprints; non-peer-reviewed evidence.
pubmed|PubMed|intl|api|planned|https://www.ncbi.nlm.nih.gov/home/develop/api/|NCBI E-utilities; optional NCBI_API_KEY.
pmc|PubMed Central|intl|conditional|blocked|https://pmc.ncbi.nlm.nih.gov/tools/developers/|Authorized automated services only; OA subset for text.
europepmc|Europe PMC|intl|api|implemented|https://europepmc.org/developers|Life-science literature. Record-level rights.
ntrs|NASA NTRS|intl|api|planned|https://ntrs.nasa.gov/|Verify repository API and rights.
agris|FAO AGRIS|intl|harvest|planned|https://agris.fao.org/|Verify usage terms.
worldbankokr|World Bank OKR|intl|harvest|planned|https://openknowledge.worldbank.org/|Verify export and licence.
doab|DOAB|intl|harvest|planned|https://www.doabooks.org/|Verify OAI endpoint.
oapen|OAPEN|intl|harvest|planned|https://www.oapen.org/|Verify record rights.
gutenberg|Project Gutenberg|intl|harvest|planned|https://www.gutenberg.org/ebooks/offline_catalogs.html|Public-domain texts; check local copyright and trademark terms.
openlibrary|Open Library|intl|api|planned|https://openlibrary.org/developers/api|Follow public-good usage guidelines.
openstax|OpenStax|intl|link|link-only|https://openstax.org/|Check title-specific licence (some NC).
otl|Open Textbook Library|intl|link|link-only|https://open.umn.edu/opentextbooks|Verify licensing per book.
oercommons|OER Commons|intl|link|link-only|https://oercommons.org/|Verify terms.
wikibooks|Wikibooks|intl|api|planned|https://www.wikibooks.org/|Attribution/licence; background source only.
wikisource|Wikisource|intl|api|planned|https://www.wikisource.org/|Record-specific rights.
loc|Library of Congress|intl|api|planned|https://www.loc.gov/apis/|Rights statements per item.
openalex-ph|OpenAlex: Philippine open-access works|ph|api|implemented|https://docs.openalex.org/api-entities/works/filter-works|Works by Philippine institutions or in Philippine-hosted journals and repositories (country_code:PH). Searched by the Filipiniana Repository page. Not live-verified.
doaj-ph|DOAJ: Philippine open-access journals|ph|api|implemented|https://doaj.org/docs/api/|Articles from journals with country PH. Searched by the Filipiniana Repository page. Licence shown only when DOAJ supplies it.
commons-ph|Wikimedia Commons: Filipiniana images|ph|api|implemented|https://www.mediawiki.org/wiki/API:Main_page|Only CC0, public-domain and CC BY images are shown. Searched by the Filipiniana Repository page.
ia-ph|Internet Archive: Philippine public-domain and CC items|ph|api|implemented|https://archive.org/advancedsearch.php|Items about the Philippines with a CC0, public-domain or CC BY licence URL. Searched by the Filipiniana Repository page.
serp-ph|SERP-P (PIDS)|ph|link|link-only|https://serp-p.pids.gov.ph/|Philippine socioeconomic research. Harvest permission not verified.
pids|PIDS|ph|link|link-only|https://www.pids.gov.ph/|Development, education, governance.
herdin|HERDIN|ph|link|link-only|https://www.herdin.ph/|Philippine health research. Permission/API not verified.
pej|Philippine E-Journals|ph|link|link-only|https://ejournals.ph/|Mixed/subscription access. No scraping.
upd-journals|UP Diliman Journals Online|ph|link|link-only|https://journals.upd.edu.ph/|Journal-specific OAI access not verified.
pjs|Philippine Journal of Science|ph|link|link-only|https://philjournalsci.dost.gov.ph/|Verify rights.
pjd|Philippine Journal of Development|ph|link|link-only|https://www.pids.gov.ph/content/publication/index-pjd|Verify rights.
dlsu|Animo Repository (DLSU)|ph|link|link-only|https://animorepository.dlsu.edu.ph/|Theses and institutional research. Permission not verified.
admu|Archium Ateneo|ph|link|link-only|https://archium.ateneo.edu/|Permission not verified.
uplb|UPLB Knowledge Digital Repository|ph|link|link-only|https://www.ukdr.uplb.edu.ph/|Verify URL and permissions.
psa-openstat|PSA OpenSTAT|ph|api|planned|https://openstat.psa.gov.ph/API-Documentation|Official statistics. Verify terms and dataset updates.
bsp|Bangko Sentral ng Pilipinas|ph|link|link-only|https://www.bsp.gov.ph/|Official tables and downloads.
nlp|National Library of the Philippines|ph|link|link-only|https://web.nlp.gov.ph/|Heritage and bibliographic materials. Verify rights.
pchrd|DOST-PCHRD|ph|link|link-only|https://www.pchrd.dost.gov.ph/|Health research and development.
gazette|Official Gazette|ph|link|link-only|https://www.officialgazette.gov.ph/|Laws and issuances; verify version.
sc-elibrary|Supreme Court E-Library|ph|link|link-only|https://elibrary.judiciary.gov.ph/|Jurisprudence; verify official citations.
worldbankdata|World Bank Open Data|data|api|planned|https://data.worldbank.org/|Indicators.
who-gho|WHO GHO|data|api|planned|https://www.who.int/data/gho|Health statistics.
unesco-uis|UNESCO UIS|data|harvest|planned|https://uis.unesco.org/|Education and literacy statistics.
figshare|Figshare|data|api|planned|https://docs.figshare.com/|Record rights.
dataverse|Harvard Dataverse|data|api|planned|https://dataverse.harvard.edu/|Verify deposit terms.`;
const SCOPE = { intl: 'international', ph: 'philippines', data: 'data' };
export const REGISTRY = ROWS.split('\n').map((l) => { const [id, name, scope, method, adapter, url, note] = l.split('|'); return { id, name, scope: SCOPE[scope], method, adapter, url, note, enabled: adapter === 'implemented', disabledReason: adapter === 'implemented' ? null : ({ 'link-only': 'Link only: no documented automated access verified', planned: 'Adapter not yet written', blocked: 'Credentials, licence or provider permission required' })[adapter], verifiedLive: false, lastVerified: null }; });
export const bySource = (id) => REGISTRY.find((s) => s.id === id) || null;
export const summary = () => REGISTRY.reduce((a, s) => ((a[s.adapter] = (a[s.adapter] || 0) + 1), a), { total: REGISTRY.length });
