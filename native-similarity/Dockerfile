FROM python:3.11-slim-trixie
RUN apt-get update && apt-get install -y --no-install-recommends r-base-dev r-cran-jsonlite r-cran-r6 r-cran-digest r-cran-assertthat r-cran-dplyr r-cran-nlp r-cran-matrix r-cran-rcppprogress r-cran-stringr r-cran-tibble r-cran-tidyr r-cran-bh r-cran-rcpp ca-certificates && rm -rf /var/lib/apt/lists/*
RUN Rscript -e 'install.packages("https://cran.r-project.org/src/contrib/textreuse_1.0.2.tar.gz", repos=NULL, type="source"); stopifnot(requireNamespace("textreuse", quietly=TRUE))'
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY worker.py compare.R test_worker.py ./
RUN python -m unittest -v test_worker
USER nobody
CMD ["sh","-c","exec gunicorn --bind 0.0.0.0:${PORT:-8080} --workers 2 --timeout 45 worker:application"]
