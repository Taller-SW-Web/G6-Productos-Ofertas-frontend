import { stockPageSize } from "../services/stockPagination";

// The product and location cells can span several lines.
export const stockLoadingTable = { rows: stockPageSize, rowHeight: 74 };
