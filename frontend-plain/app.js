const loadProductBtn = document.getElementById("load-products");
const statusMessage = document.getElementById("status-message");
const productsTable = document.getElementById("products-table");
const productRows = document.getElementById("product-rows");

loadProductBtn.addEventListener("click", loadProducts);

/** 每次點擊只查詢一次；提示與按鈕狀態由這個流程統一處理。 */
async function loadProducts() {
    loadProductBtn.disabled = true;
    productRows.replaceChildren();
    productsTable.hidden = true;
    statusMessage.textContent = "載入中…";

    try {
        const response = await fetch("/api/products");
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        const products = readProducts(data);
        if (products.length === 0) {
            statusMessage.textContent = "目前沒有可售商品。";
            return;
        }

        renderProducts(products);
        productsTable.hidden = false;
        statusMessage.textContent = `載入成功，共 ${products.length} 筆商品。`;
    } catch (error) {
        console.error("Error fetching products:", error);
        statusMessage.textContent = "載入失敗，請稍後再試。";
    } finally {
        loadProductBtn.disabled = false;
    }
}

/** 先檢查整份清單；任一必要欄位不符就拒絕，不略過壞資料或當成空清單。 */
function readProducts(data) {
    if (data === null || typeof data !== "object" || Array.isArray(data)
        || !Array.isArray(data.items) || !data.items.every(isProduct)) {
        throw new Error("Invalid product response");
    }
    return data.items;
}

function isProduct(product) {
    return product !== null && typeof product === "object" && !Array.isArray(product)
        && typeof product.name === "string" && product.name.trim() !== ""
        && Number.isInteger(product.unitPrice) && product.unitPrice > 0
        && Number.isInteger(product.availableQuantity) && product.availableQuantity >= 0;
}

/** 只把已通過檢查的資料建立為商品列，不決定載入或錯誤提示。 */
function renderProducts(products) {
    for (const product of products) {
        const row = document.createElement("tr");
        for (const value of [product.name, `NT$ ${product.unitPrice}`, `${product.availableQuantity} 件`]) {
            const td = document.createElement("td");
            td.textContent = value;
            row.appendChild(td);
        }
        productRows.appendChild(row);
    }
}
