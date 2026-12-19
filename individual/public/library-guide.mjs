export function guide(text){
 if(!/\b(?:library (?:hours|opening|rules|policies|location|card|open|closed)|borrow (?:a |the |\d+ )?books?|overdue fines?|reserve a (?:room|section)|our librarian)\b/i.test(text))return null;
 return {guideId:'school',reply:'For borrowing, opening hours, or reservations, open School Access and select your institution. Here you can search public books and use Read Studio.',chips:[{label:'School Access',go:'https://scholinexus.com/#loginSection'}]};
}
