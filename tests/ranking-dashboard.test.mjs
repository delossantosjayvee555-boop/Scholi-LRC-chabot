import test from 'node:test';
import assert from 'node:assert/strict';
import {importedBooks,cleanBoard,publicBoard,parseBorrowTable} from '../public/top-core.mjs';
import {mergeTotals} from '../lib/top/sync.mjs';

test('full book list is replaced by the new ranking and keeps the matching post',()=>{
 const previous=cleanBoard({books:Array.from({length:10},(_,i)=>({title:'Book '+i,borrowed:10-i,cover:i,category:'Fiction'}))}).books;
 const result=importedBooks(previous,[{title:'Book 4',count:6},{title:'Book 41',count:11}]);
 const books=publicBoard({books:result}).books;
 assert.equal(books.length,2);
 assert.equal(books[0].title,'Book 41');
 assert.equal(books[0].cover,null);
 assert.equal(books[1].id,previous[4].id);
 assert.equal(books[1].category,'Fiction');
 assert.match(books[1].cover,/v=4$/);
});
test('book metadata persists across sync and the correct edition reaches the landing post',()=>{
 const book={title:'Sample',author:'Author',category:'Science',isbn:'9781234567890',year:'2024',publisher:'Example Press',callNumber:'500 A',cover:123,borrowed:2};
 const before=cleanBoard({updated:'saved',books:[book]});
 const synced=mergeTotals(before,{borrowers:[{name:'Example Reader',grade:'4',count:5}],books:[{title:'Sample',count:5}]});
 const [post]=publicBoard(synced).books;
 for(const k of ['author','category','isbn','year','publisher','callNumber'])assert.equal(post[k],book[k]);
 assert.equal(post.borrowed,5);
 assert.equal(post.id,before.books[0].id);
});
test('zero or malformed totals do not become phantom loans',()=>{
 const result=parseBorrowTable('name,grade,section,title,count\nA,1,B,One,0\nB,3,A,Two,NaN\nC,4,A,Three,2.5\nD,4,A,Four,7');
 assert.equal(result.skipped,3);
 assert.deepEqual(result.books,[{title:'Four',count:7}]);
});
