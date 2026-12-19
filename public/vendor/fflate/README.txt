fflate 0.8.2 (MIT). Browser-only ZIP reader, no network dependency.
To rebuild in a temporary directory:
npm install --ignore-scripts fflate@0.8.2 esbuild@0.28.2
echo "export {Unzip,UnzipInflate} from 'fflate'" > entry.js
node_modules/.bin/esbuild entry.js --bundle --format=esm --minify --outfile=reader.mjs
cp node_modules/fflate/LICENSE LICENSE.txt
