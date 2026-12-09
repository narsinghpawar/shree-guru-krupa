$(function () {
  "use strict";

  const FALLBACK_IMAGE = "https://placehold.co/300x200?text=No+Image";
  let products = [];
  let cart = {};
  let wishlist = new Set();
  let quantities = {};
  let selectedBrands = new Set();
  let selectedCategory = "All Products";
  let wishlistOnly = false;
  let toastTimer = null;

  const money = (value) =>
    "₹" +
    Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(
      /[&<>"']/g,
      (ch) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[ch],
    );
  }

  function safeImageUrl(value) {
    try {
      const url = new URL(String(value || ""), window.location.href);
      if (url.protocol === "https:" || url.protocol === "http:")
        return url.href;
    } catch (error) {}
    return FALLBACK_IMAGE;
  }

  function showToast(message) {
    $("#toast").text(message).addClass("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $("#toast").removeClass("show"), 2200);
  }

  function productById(id) {
    return products.find((product) => String(product.id) === String(id));
  }

  function normalizeProducts(data) {
    if (!Array.isArray(data))
      throw new Error("products.json must contain a JSON array.");

    return data.map((item, index) => ({
      id: String(item.id == null ? index + 1 : item.id),
      name: String(item.name || "Unnamed Product"),
      brand: String(item.brand || "Other"),
      category: String(item.category || "Accessories"),
      price: Math.max(0, Number(item.price) || 0),
      mrp: Math.max(0, Number(item.mrp) || 0),
      rating: Math.max(0, Number(item.rating) || 0),
      reviews: Math.max(0, Number(item.reviews) || 0),
      stock: Math.max(0, Number(item.stock) || 0),
      popularity: Number(item.popularity) || 0,
      image: safeImageUrl(item.image),
    }));
  }

  // Load product data with jQuery AJAX. Works with VS Code Live Server
  // or any static web host. Keep products.json beside index.html.
  function loadProducts() {
    $("#productGrid").html(
      '<div class="loading"><i class="fa-solid fa-spinner fa-spin"></i> Loading products...</div>',
    );

    $.ajax({
      url: "./products.json",
      method: "GET",
      dataType: "json",
      cache: false,
    })
      .done(function (data) {
        try {
          products = normalizeProducts(data);
          products.forEach((product) => {
            quantities[product.id] = 1;
          });
          configurePriceRange();
          renderBrands();
          renderBrandChips();
          renderProducts();
        } catch (error) {
          showLoadError(error.message);
        }
      })
      .fail(function (jqXHR, textStatus, errorThrown) {
        let message = "Unable to load products.json.";
        if (jqXHR.status === 404) {
          message =
            "products.json was not found. Keep it in the same folder as index.html.";
        } else if (location.protocol === "file:") {
          message =
            "Run index.html through VS Code Live Server; browsers block AJAX requests from file:// pages.";
        } else if (errorThrown) {
          message += " " + errorThrown;
        }
        showLoadError(message);
        console.error("Product JSON request failed:", textStatus, errorThrown);
      });
  }

  function showLoadError(message) {
    $("#productGrid").html(
      '<div class="loading">Could not load products: ' +
        escapeHtml(message) +
        "</div>",
    );
    $("#itemCount").text("(0 items)");
  }

  function configurePriceRange() {
    const highest = Math.ceil(
      products.reduce((max, p) => Math.max(max, p.price), 0),
    );
    const rangeMax = Math.max(1, highest);
    $("#maxRange").attr({ min: 0, max: rangeMax }).val(rangeMax);
    $("#minPrice").val(0);
    $("#maxPrice").val(rangeMax);
  }

  function renderBrands() {
    const counts = {};
    products.forEach((p) => {
      counts[p.brand] = (counts[p.brand] || 0) + 1;
    });

    const brands = Object.keys(counts).sort((a, b) => a.localeCompare(b));
    const html = brands
      .map(
        (brand) => `
      <label class="check-row brand-option">
        <input type="checkbox" class="brand-checkbox" value="${escapeHtml(brand)}"
          ${selectedBrands.has(brand) ? "checked" : ""}>
        ${escapeHtml(brand)}
        <span>${counts[brand]}</span>
      </label>
    `,
      )
      .join("");

    $("#brandOptions").html(
      html || '<p class="muted">No brands available.</p>',
    );
  }

  function renderBrandChips() {
    const brands = [...new Set(products.map((p) => p.brand))].sort((a, b) =>
      a.localeCompare(b),
    );

    let html = "<strong>Brands:</strong>";
    html += `<button class="brand-chip ${selectedBrands.size === 0 ? "active" : ""}"
      data-brand="__all__">All Brands</button>`;

    brands.forEach((brand) => {
      html += `<button class="brand-chip ${selectedBrands.has(brand) ? "active" : ""}"
        data-brand="${escapeHtml(brand)}">${escapeHtml(brand)}</button>`;
    });

    $("#brandChips").html(html);
  }

  function getFilteredProducts() {
    const search = $.trim($("#searchInput").val()).toLowerCase();
    const minValue = $("#minPrice").val();
    const maxValue = $("#maxPrice").val();
    const minPrice = minValue === "" ? 0 : Math.max(0, Number(minValue));
    const maxPrice = maxValue === "" ? Infinity : Math.max(0, Number(maxValue));
    const inStock = $("#inStock").is(":checked");
    const outStock = $("#outStock").is(":checked");

    let result = products.filter((p) => {
      const searchText = (
        p.name +
        " " +
        p.brand +
        " " +
        p.category
      ).toLowerCase();
      const matchesSearch = !search || searchText.includes(search);
      const matchesCategory =
        selectedCategory === "All Products" || p.category === selectedCategory;
      const matchesBrand =
        selectedBrands.size === 0 || selectedBrands.has(p.brand);
      const matchesPrice = p.price >= minPrice && p.price <= maxPrice;

      let matchesStock = true;
      if (inStock && !outStock) matchesStock = p.stock > 0;
      if (outStock && !inStock) matchesStock = p.stock <= 0;

      const matchesWishlist = !wishlistOnly || wishlist.has(p.id);
      return (
        matchesSearch &&
        matchesCategory &&
        matchesBrand &&
        matchesPrice &&
        matchesStock &&
        matchesWishlist
      );
    });

    const sort = $("#sortSelect").val();
    if (sort === "low") result.sort((a, b) => a.price - b.price);
    else if (sort === "high") result.sort((a, b) => b.price - a.price);
    else if (sort === "name")
      result.sort((a, b) => a.name.localeCompare(b.name));
    else result.sort((a, b) => b.popularity - a.popularity);

    return result;
  }

  function renderProducts() {
    const filtered = getFilteredProducts();
    $("#itemCount").text("(" + filtered.length + " items)");

    if (!filtered.length) {
      $("#productGrid").empty();
      $("#emptyState").show();
      return;
    }

    $("#emptyState").hide();

    const html = filtered
      .map((p) => {
        const discount =
          p.mrp > p.price && p.mrp > 0
            ? Math.round(((p.mrp - p.price) / p.mrp) * 100)
            : 0;
        const isWishlisted = wishlist.has(p.id);
        const qty = quantities[p.id] || 1;
        const available = p.stock > 0;

        return `
        <article class="product-card" data-product-id="${escapeHtml(p.id)}">
          <div class="product-image">
            ${p.popularity >= 95 ? '<span class="product-tag">Bestseller</span>' : ""}
            <button type="button" class="wishlist-btn ${isWishlisted ? "active" : ""}"
              data-action="wishlist" data-id="${escapeHtml(p.id)}"
              aria-label="Toggle wishlist">
              <i class="${isWishlisted ? "fa-solid" : "fa-regular"} fa-heart"></i>
            </button>
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}"
              loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
          </div>

          <div class="product-info">
            <h3>${escapeHtml(p.name)}</h3>
            <div class="product-brand">${escapeHtml(p.brand)}</div>
            <div class="rating">★★★★★
              <span>${p.rating.toFixed(1)} (${p.reviews})</span>
            </div>

            <div class="price-row">
              <span class="selling-price">${money(p.price)}</span>
              ${
                p.mrp > p.price
                  ? `<span class="old-price">${money(p.mrp)}</span>
                <span class="discount">${discount}% OFF</span>`
                  : ""
              }
            </div>

            <span class="stock-label ${available ? "" : "out"}">
              <i class="fa-solid fa-circle"></i>
              ${available ? "In Stock (" + p.stock + ")" : "Out of Stock"}
            </span>

            <div class="card-actions">
              <div class="quantity">
                <button type="button" data-action="quantity-minus"
                  data-id="${escapeHtml(p.id)}" aria-label="Decrease quantity">−</button>
                <span>${qty}</span>
                <button type="button" data-action="quantity-plus"
                  data-id="${escapeHtml(p.id)}" aria-label="Increase quantity">+</button>
              </div>
              <button type="button" class="add-cart" data-action="add"
                data-id="${escapeHtml(p.id)}" ${available ? "" : "disabled"}>
                <i class="fa-solid fa-cart-shopping"></i> Add to Cart
              </button>
            </div>
          </div>
        </article>
      `;
      })
      .join("");

    $("#productGrid").html(html);
  }

  function updateCounts() {
    const totalQuantity = Object.values(cart).reduce(
      (sum, item) => sum + item.quantity,
      0,
    );
    $("#cartCount").text(totalQuantity);
    $("#wishlistCount").text(wishlist.size);
  }

  function renderCart() {
    const items = Object.values(cart);
    if (!items.length) {
      $("#cartItems").html(
        '<p style="text-align:center;color:#77837b;padding:40px 10px">Your cart is empty.</p>',
      );
      $("#cartTotal").text(money(0));
      updateCounts();
      return;
    }

    let total = 0;
    const html = items
      .map((item) => {
        const p = item.product;
        const subtotal = p.price * item.quantity;
        total += subtotal;

        return `
        <div class="cart-item">
          <img class="cart-item-image" src="${escapeHtml(p.image)}"
            alt="${escapeHtml(p.name)}"
            onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
          <div class="cart-item-info">
            <strong>${escapeHtml(p.name)}</strong>
            <span>${money(p.price)} × ${item.quantity} = ${money(subtotal)}</span>
          </div>
          <button type="button" class="remove-item" data-action="remove"
            data-id="${escapeHtml(p.id)}" aria-label="Remove item">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      `;
      })
      .join("");

    $("#cartItems").html(html);
    $("#cartTotal").text(money(total));
    updateCounts();
  }

  function addToCart(id) {
    const p = productById(id);
    if (!p || p.stock <= 0) {
      showToast("Product is out of stock.");
      return;
    }

    const qty = quantities[id] || 1;
    const alreadyInCart = cart[id] ? cart[id].quantity : 0;

    if (alreadyInCart + qty > p.stock) {
      showToast("Only " + p.stock + " item(s) are available.");
      return;
    }

    if (!cart[id]) cart[id] = { product: p, quantity: 0 };
    cart[id].quantity += qty;
    quantities[id] = 1;

    renderProducts();
    renderCart();
    showToast(p.name + " added to cart.");
  }

  function openCart() {
    renderCart();
    $("#cartDrawer").addClass("show");
    $("#cartOverlay").addClass("show");
  }

  function closeCart() {
    $("#cartDrawer").removeClass("show");
    $("#cartOverlay").removeClass("show");
  }

  function resetFilters() {
    selectedBrands.clear();
    selectedCategory = "All Products";
    wishlistOnly = false;

    $("#searchInput, #brandSearch").val("");
    $("#minPrice").val(0);
    configurePriceRange();
    $("#inStock, #outStock").prop("checked", false);
    $("#sortSelect").val("popular");
    $(".category-btn")
      .removeClass("active")
      .filter('[data-category="All Products"]')
      .addClass("active");

    renderBrands();
    renderBrandChips();
    renderProducts();
  }

  function toggleFilters() {
    $("#sidebar").toggleClass("show");
  }

  // Category selection
  $(document).on("click", ".category-btn", function () {
    $(".category-btn").removeClass("active");
    $(this).addClass("active");
    selectedCategory = String($(this).data("category") || "All Products");
    renderProducts();
    if (window.innerWidth <= 900) $("#sidebar").removeClass("show");
  });

  // Search and sort
  $("#searchInput").on("input", function () {
    wishlistOnly = false;
    renderProducts();
  });
  $(".search-box button").on("click", function () {
    wishlistOnly = false;
    renderProducts();
  });
  $("#sortSelect").on("change", renderProducts);

  // Brand search, checkboxes and chips
  $("#brandSearch").on("input", function () {
    const term = $(this).val().toLowerCase();
    $(".brand-option").each(function () {
      $(this).toggle($(this).text().toLowerCase().includes(term));
    });
  });

  $("#brandOptions").on("change", ".brand-checkbox", function () {
    const brand = String($(this).val());
    if (this.checked) selectedBrands.add(brand);
    else selectedBrands.delete(brand);
    wishlistOnly = false;
    renderBrandChips();
    renderProducts();
  });

  $("#brandChips").on("click", ".brand-chip", function () {
    const brand = String($(this).data("brand"));
    if (brand === "__all__") selectedBrands.clear();
    else if (selectedBrands.has(brand)) selectedBrands.delete(brand);
    else selectedBrands.add(brand);

    renderBrands();
    renderBrandChips();
    wishlistOnly = false;
    renderProducts();
  });

  // Price controls
  $("#minPrice, #maxPrice").on("input change", function () {
    const min = Number($("#minPrice").val()) || 0;
    const max = $("#maxPrice").val() === "" ? 0 : Number($("#maxPrice").val());
    if ($("#maxPrice").val() !== "") $("#maxRange").val(Math.max(0, max));
    wishlistOnly = false;
    renderProducts();
  });

  $("#maxRange").on("input", function () {
    $("#maxPrice").val($(this).val());
    wishlistOnly = false;
    renderProducts();
  });

  // Availability
  $("#inStock, #outStock").on("change", function () {
    wishlistOnly = false;
    renderProducts();
  });

  // Product card actions (delegated for dynamically rendered cards)
  $("#productGrid").on("click", "[data-action]", function () {
    const action = $(this).data("action");
    const id = String($(this).data("id"));
    const p = productById(id);
    if (!p) return;

    if (action === "quantity-minus") {
      quantities[id] = Math.max(1, (quantities[id] || 1) - 1);
      renderProducts();
    } else if (action === "quantity-plus") {
      const next = (quantities[id] || 1) + 1;
      const cartQty = cart[id] ? cart[id].quantity : 0;
      if (next + cartQty > p.stock) {
        showToast("Available stock is only " + p.stock + ".");
        return;
      }
      quantities[id] = next;
      renderProducts();
    } else if (action === "add") {
      addToCart(id);
    } else if (action === "wishlist") {
      if (wishlist.has(id)) {
        wishlist.delete(id);
        showToast("Removed from wishlist.");
      } else {
        wishlist.add(id);
        showToast("Added to wishlist.");
      }
      renderProducts();
      updateCounts();
    }
  });

  // Header actions
  $(".header-action")
    .eq(0)
    .on("click", function () {
      wishlistOnly = !wishlistOnly;
      renderProducts();
      showToast(
        wishlistOnly ? "Showing wishlist products." : "Showing all products.",
      );
    });
  $(".header-action").eq(1).on("click", openCart);
  $(".header-action")
    .eq(2)
    .on("click", function () {
      showToast("Login page coming soon.");
    });

  // Cart actions
  $(".cart-overlay, .close-cart").on("click", closeCart);
  $("#cartItems").on("click", '[data-action="remove"]', function () {
    const id = String($(this).data("id"));
    delete cart[id];
    renderCart();
    renderProducts();
    showToast("Product removed from cart.");
  });

  // Checkout placeholder: no order is submitted or stock changed yet.
  $(".checkout-btn").on("click", function () {
    if (!Object.keys(cart).length) {
      showToast("Please add products to cart first.");
      return;
    }
    showToast("Checkout is not connected yet.");
  });

  // Reset and mobile filters
  $(".reset-btn").on("click", resetFilters);
  $(".mobile-filter-btn, .sidebar-close").on("click", toggleFilters);

  $(document).on("keydown", function (event) {
    if (event.key === "Escape") {
      closeCart();
      $("#sidebar").removeClass("show");
    }
  });

  loadProducts();
});
