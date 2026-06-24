import { useEffect, useState } from "react";

const API = "https://codevector-product-catalog-lkva.onrender.com/api/products";

function App() {
  const [products, setProducts] = useState([]);
  const [category, setCategory] = useState("");
  const [cursor, setCursor] = useState(null);
  const [cursorStack, setCursorStack] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchProducts = async (
    nextCursor = null,
    selectedCategory = category
  ) => {
    setLoading(true);

    let url = `${API}?limit=20`;

    if (selectedCategory) {
      url += `&category=${selectedCategory}`;
    }

    if (nextCursor) {
      url += `&cursor=${nextCursor}`;
    }

    const res = await fetch(url);
    const data = await res.json();

    setProducts(data.data);
    setCursor(data.pagination.nextCursor);

    setLoading(false);
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleCategoryChange = (e) => {
    const value = e.target.value;

    setCategory(value);
    setCursor(null);
    setCursorStack([]);

    fetchProducts(null, value);
  };

  const nextPage = () => {
    if (!cursor) return;

    setCursorStack((prev) => [...prev, cursor]);
    fetchProducts(cursor);
  };

  const previousPage = () => {
    if (cursorStack.length <= 1) {
      setCursorStack([]);
      fetchProducts(null);
      return;
    }

    const newStack = [...cursorStack];
    newStack.pop();

    const previousCursor = newStack[newStack.length - 1];

    setCursorStack(newStack);

    if (previousCursor) {
      fetchProducts(previousCursor);
    } else {
      fetchProducts(null);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        justifyContent: "center",
        padding: "40px 20px",
       
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "1100px",
          textAlign: "center",
        }}
      >
        <h1>Product Catalogue</h1>

        <select
          value={category}
          onChange={handleCategoryChange}
          style={{
            padding: "10px",
            marginBottom: "20px",
            minWidth: "220px",
          }}
        >
          <option value="">All Categories</option>
          <option value="Electronics">Electronics</option>
          <option value="Books">Books</option>
          <option value="Clothing">Clothing</option>
          <option value="Food">Food</option>
          <option value="Office">Office</option>
          <option value="Sports">Sports</option>
          <option value="Toys">Toys</option>
          <option value="Beauty">Beauty</option>
          <option value="Automotive">Automotive</option>
        </select>

        {loading ? (
          <p>Loading...</p>
        ) : (
          <>
            <table
              border="1"
              cellPadding="10"
              style={{
                width: "100%",
                borderCollapse: "collapse",
                
              }}
            >
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                </tr>
              </thead>

              <tbody>
                {products.map((p) => (
                  <tr key={p._id}>
                    <td>{p.name}</td>
                    <td>{p.category}</td>
                    <td>${p.price}</td>
                    <td>{p.stock}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div
              style={{
                marginTop: "25px",
                display: "flex",
                justifyContent: "center",
                gap: "15px",
              }}
            >
              <button
                onClick={previousPage}
                disabled={cursorStack.length === 0}
                style={{
                  padding: "10px 20px",
                  cursor:
                    cursorStack.length === 0 ? "not-allowed" : "pointer",
                }}
              >
                Previous
              </button>

              <button
                onClick={nextPage}
                disabled={!cursor}
                style={{
                  padding: "10px 20px",
                  cursor: !cursor ? "not-allowed" : "pointer",
                }}
              >
                Next
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default App;