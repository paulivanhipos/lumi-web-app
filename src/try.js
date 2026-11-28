const { tokenize } = require('./lexer');

const tokens = tokenize(`allow user bob on resource book;`);
console.table(tokens);
