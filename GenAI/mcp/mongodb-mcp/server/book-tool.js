import { z } from 'zod';

export const bookLookupTool = 'find_books_by_author';
export const bookLookupDescription = 'Find up to 10 books in the inventory by an exact author name.';
export const bookLookupInput = z.object({ author: z.string().trim().min(1) });
