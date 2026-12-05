(() => {
  if (window.__nuvoraFashionTaxonomyEnhancements) return;
  window.__nuvoraFashionTaxonomyEnhancements = true;

  const departments = [
    { id: "clothing", label: "Clothing", description: "Apparel, everyday pieces and occasion dressing", slugs: ["dresses","tops-blouses","shirts","trousers-jeans","skirts","co-ords-matching-sets","jumpsuits-playsuits","knitwear","jackets-coats","activewear","loungewear-sleepwear","occasionwear"] },
    { id: "shoes", label: "Shoes", description: "Footwear for everyday, work and events", slugs: ["heels","flats","sneakers","boots","sandals"] },
    { id: "bags", label: "Bags", description: "Handbags and bags for different occasions", slugs: ["handbags","tote-shopper-bags","crossbody-shoulder-bags","clutches-evening-bags"] },
    { id: "jewellery", label: "Jewellery & Watches", description: "Finishing details and everyday accessories", slugs: ["jewellery","watches"] },
    { id: "accessories", label: "Accessories", description: "The final details that complete an outfit", slugs: ["sunglasses","belts-scarves","hair-accessories","other-fashion-accessories"] }
  ];
  const deptBySlug = Object.fromEntries(departments.flatMap(dept => dept.slugs.map(slug => [slug, dept.id])));
  const deptLabel = id => departments.find(dept => dept.id === id)?.label || "Accessories";
  const normalizeDepartment = value => departments.some(dept => dept.id === String(value || "")) ? String(value) : "accessories";
  const inferDepartment = category => {
    const slug = String(category?.slug || category?.id || "").toLowerCase();
    if (deptBySlug[slug]) return deptBySlug[slug];
    const text = [category?.name, category?.description, slug].filter(Boolean).join(" ").toLowerCase();
    if (/dress|gown|blouse|shirt|top|trouser|jean|denim|skirt|co.?ord|jumpsuit|playsuit|knit|cardigan|coat|jacket|activewear|lounge|sleepwear|occasion/.test(text)) return "clothing";
    if (/heel|shoe|sneaker|trainer|boot|sandal|loafer|flat/.test(text)) return "shoes";
    if (/bag|tote|clutch|purse|handbag/.test(text)) return "bags";
    if (/jewel|jewell|watch|earring|necklace|bracelet|ring/.test(text)) return "jewellery";
    return "accessories";
  };
  const safe = value => typeof esc === "function" ? esc(value) : String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[ch]));
  const jsonArg = value => safe(JSON.stringify(String(value ?? "")));

  const originalDefaultCategories = skinDefaultCategories;
  skinDefaultCategories = function () {
    return originalDefaultCategories().map((category, index) => ({
      ...category,
      department: deptBySlug[category.slug] || "accessories",
      navigationVisible: true,
      homeFeatured: false,
      sortOrder: index + 1,
      builtIn: true
    }));
  };

  const originalStoreCategoryOptions = skinStoreCategoryOptions;
  skinStoreCategoryOptions = function () {
    const values = originalStoreCategoryOptions();
    return values.map(category => {
      const department = normalizeDepartment(category.department || inferDepartment(category));
      const plainName = String(category.name || "");
      return { ...category, department, plainName, name: deptLabel(department) + " / " + plainName };
    });
  };

  const originalMergeSkinSiteConfig = mergeSkinSiteConfig;
  mergeSkinSiteConfig = function (raw) {
    const config = originalMergeSkinSiteConfig(raw);
    const rawCategories = Array.isArray(raw?.customCategories) ? raw.customCategories : [];
    config.customCategories = (config.customCategories || []).map((category, index) => {
      const source = rawCategories.find(item => String(item?.slug || item?.id || "") === String(category.slug));
      const storedOrder = Number(source?.sortOrder);
      return {
        ...category,
        department: normalizeDepartment(source?.department || inferDepartment(category)),
        navigationVisible: source?.navigationVisible !== false,
        homeFeatured: source?.homeFeatured === true,
        sortOrder: Number.isFinite(storedOrder) && storedOrder > 0 ? Math.min(999, storedOrder) : index + 1
      };
    });
    // Older versions promoted every custom category into a standalone header link.
    // Keep those generated links out of the top-level navigation now that the
    // taxonomy is department-based; department menus will own category discovery.
    const generatedCategoryLinks = new Set(config.customCategories.map(category => "category-" + String(category.slug)));
    config.navigationItems = (config.navigationItems || []).filter(link => !generatedCategoryLinks.has(String(link.id || "")));
    return config;
  };

  function productCountForCategory(slug) {
    const products = Array.isArray(adminProducts) ? adminProducts.filter(product => typeof isSkinProduct !== "function" || isSkinProduct(product)) : [];
    const map = skinBuilderConfig?.productCategoryMap || {};
    return products.filter(product => {
      const explicit = String(map[String(product.id)] || "");
      return explicit ? explicit === String(slug) : String(inferSkinProductCategory(product) || "") === String(slug);
    }).length;
  }

  function renderCategoryRow(category, custom) {
    const slug = String(category.slug || category.id || "");
    const productCount = productCountForCategory(slug);
    const selected = skinStudioSelection?.type === (custom ? "category" : "default-category") && String(skinStudioSelection.id) === slug;
    const label = custom ? "Custom" : "Built in";
    return '<div class="nv-taxonomy-row" data-category-search="' + safe([category.name, category.slug, category.description, deptLabel(category.department)].join(" ").toLowerCase()) + '">' +
      '<div class="nv-taxonomy-row-main"><span class="nv-taxonomy-leaf" aria-hidden="true"></span><div class="nv-taxonomy-row-copy"><b>' + safe(category.name) + '</b><small>/' + safe(category.slug) + '</small></div></div>' +
      '<div class="nv-taxonomy-row-meta"><span class="nv-taxonomy-pill ' + (custom ? 'custom' : '') + '">' + label + '</span><span class="nv-taxonomy-pill count">' + productCount + ' products</span>' +
      '<button class="nv-taxonomy-edit" type="button" aria-pressed="' + String(!!selected) + '" onclick="selectSkinItem(' + (custom ? "'category'" : "'default-category'") + ',' + jsonArg(slug) + ')">' + (custom ? "Edit" : "View") + '</button></div></div>';
  }

  const originalRenderSkinLibrary = renderSkinLibrary;
  renderSkinLibrary = function () {
    if (typeof skinStudioTab === "undefined" || skinStudioTab !== "categories") return originalRenderSkinLibrary();
    const root = document.getElementById("skinLibraryItems");
    if (!root) return;
    const outline = document.getElementById("skinBuilderSections");
    if (outline) outline.hidden = true;
    root.hidden = false;
    if (!skinBuilderConfig) {
      root.innerHTML = '<div class="studio-library-empty">Loading your fashion taxonomy…</div>';
      return;
    }
    const builtIns = skinDefaultCategories();
    const custom = (skinBuilderConfig.customCategories || []).map(category => ({
      ...category,
      department: normalizeDepartment(category.department || inferDepartment(category))
    }));
    const allCategories = [...builtIns, ...custom];
    const query = String(window.__nuvoraTaxonomySearch || "").trim().toLowerCase();
    const products = Array.isArray(adminProducts) ? adminProducts.filter(product => typeof isSkinProduct !== "function" || isSkinProduct(product)) : [];
    const openDepartments = window.__nuvoraTaxonomyOpen || (window.__nuvoraTaxonomyOpen = { clothing: true });
    const totalCount = allCategories.length;
    const assignedCount = Object.keys(skinBuilderConfig.productCategoryMap || {}).length;
    const visibleCount = custom.filter(category => category.navigationVisible !== false).length;
    let groupMarkup = departments.map((department, index) => {
      const items = allCategories
        .filter(category => normalizeDepartment(category.department || inferDepartment(category)) === department.id)
        .filter(category => !query || [category.name, category.slug, category.description, department.label].join(" ").toLowerCase().includes(query))
        .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0) || String(a.name).localeCompare(String(b.name)));
      if (query && !items.length) return "";
      const isOpen = query ? true : !!openDepartments[department.id];
      return '<details class="nv-taxonomy-department" ' + (isOpen ? "open" : "") + ' ontoggle="if(this.open){window.__nuvoraTaxonomyOpen=window.__nuvoraTaxonomyOpen||{};window.__nuvoraTaxonomyOpen[' + jsonArg(department.id) + ']=true;}else{window.__nuvoraTaxonomyOpen=window.__nuvoraTaxonomyOpen||{};window.__nuvoraTaxonomyOpen[' + jsonArg(department.id) + ']=false;}">' +
        '<summary><span class="nv-taxonomy-department-title"><span class="nv-taxonomy-department-number">' + String(index + 1).padStart(2, "0") + '</span><span><b>' + safe(department.label) + '</b><small>' + safe(department.description) + '</small></span></span>' +
        '<span class="nv-taxonomy-department-meta"><span class="nv-taxonomy-department-count">' + items.length + ' categories</span><button class="nv-taxonomy-add-subcategory" type="button" onclick="event.preventDefault();event.stopPropagation();openSkinAddForDepartment(' + jsonArg(department.id) + ')">＋ Add subcategory</button></span></summary>' +
        '<div class="nv-taxonomy-children">' + (items.length ? items.map(category => renderCategoryRow(category, !category.builtIn && custom.some(item => String(item.slug) === String(category.slug)))).join("") : '<div class="nv-taxonomy-empty">No categories in this department yet.</div>') + '</div></details>';
    }).join("");
    if (query && !groupMarkup) groupMarkup = '<div class="nv-taxonomy-empty">No categories match “' + safe(query) + '”.</div>';
    const productTotal = products.length;
    root.innerHTML = '<div class="nv-taxonomy-workspace">' +
      '<section class="nv-taxonomy-intro"><span class="nv-taxonomy-kicker">NUVORA · CATALOG STRUCTURE</span><h4>Departments &amp; categories</h4><p>Departments organise the store. Subcategories classify products. Collections are curated edits and stay separate from the catalogue structure.</p>' +
      '<div class="nv-taxonomy-stats"><div class="nv-taxonomy-stat"><b>' + departments.length + '</b><span>Departments</span></div><div class="nv-taxonomy-stat"><b>' + totalCount + '</b><span>Categories</span></div><div class="nv-taxonomy-stat"><b>' + productTotal + '</b><span>Products</span></div></div></section>' +
      '<label class="nv-taxonomy-search"><span>Find a category</span><input type="search" id="nvTaxonomySearch" value="' + safe(query) + '" placeholder="Search dresses, bags, heels…" oninput="filterSkinCategoryWorkspace(this.value)" aria-label="Search fashion categories"></label>' +
      groupMarkup +
      '<div class="nv-taxonomy-collections-note"><b>Keep the roles separate.</b> Categories decide where a product belongs. Collections such as “Quiet Luxury” or “Workwear Edit” curate products across categories. They are managed separately.</div>' +
      '<button type="button" class="studio-outline-add" onclick="openSkinAddForDepartment(\'clothing\')">＋ Add a subcategory</button>' +
      '</div>';
  };

  window.filterSkinCategoryWorkspace = function (value) {
    const input = document.getElementById("nvTaxonomySearch");
    const caret = input?.selectionStart ?? String(value || "").length;
    window.__nuvoraTaxonomySearch = String(value || "");
    renderSkinLibrary();
    const nextInput = document.getElementById("nvTaxonomySearch");
    if (nextInput) {
      nextInput.focus();
      const position = Math.min(caret, nextInput.value.length);
      nextInput.setSelectionRange(position, position);
    }
  };

  function categoryQuickForm(departmentId) {
    const panel = document.getElementById("skinQuickAddPanel");
    if (!panel) return;
    skinQuickAddType = "category";
    panel.hidden = false;
    panel.innerHTML = '<h4>Create a subcategory</h4>' +
      '<label>Department<select id="skinQuickDepartment">' + departments.map(department => '<option value="' + safe(department.id) + '" ' + (department.id === normalizeDepartment(departmentId) ? "selected" : "") + '>' + safe(department.label) + '</option>').join("") + '</select></label>' +
      '<label>Category name<input id="skinQuickTitle" maxlength="100" placeholder="e.g. Occasion Dresses"></label>' +
      '<label>URL slug<input id="skinQuickSlug" maxlength="80" placeholder="occasion-dresses"></label>' +
      '<label>Description<textarea id="skinQuickDescription" maxlength="1000" placeholder="What shoppers will find in this category"></textarea></label>' +
      '<label>Category image URL (optional)<input id="skinQuickImage" type="url" maxlength="1600" placeholder="https://…"></label>' +
      '<label class="nv-taxonomy-placement"><span><input id="skinQuickNavigationVisible" type="checkbox" checked> Include in its department menu</span><span><input id="skinQuickHomeFeatured" type="checkbox"> Make eligible for a homepage feature</span></label>' +
      '<div class="studio-quick-actions"><button class="btn" type="button" onclick="closeSkinQuickAdd()">Cancel</button><button class="btn primary" type="button" onclick="createSkinQuickItem()">Create subcategory</button></div>';
  }

  const originalOpenSkinAdd = openSkinAdd;
  openSkinAdd = function (type) {
    if (type === "category") return categoryQuickForm("clothing");
    return originalOpenSkinAdd(type);
  };
  window.openSkinAddForDepartment = function (departmentId) {
    categoryQuickForm(departmentId);
    document.getElementById("skinQuickDepartment")?.focus();
  };

  const originalCreateSkinQuickItem = createSkinQuickItem;
  createSkinQuickItem = function () {
    if (skinQuickAddType !== "category") return originalCreateSkinQuickItem();
    if (!skinBuilderConfig) return;
    const title = String(document.getElementById("skinQuickTitle")?.value || "").trim();
    const rawSlug = String(document.getElementById("skinQuickSlug")?.value || "").trim();
    const department = normalizeDepartment(document.getElementById("skinQuickDepartment")?.value || "");
    if (!title) return skinBuilderMessage("Enter a category name before creating it.", "error");
    const slug = skinSlug(rawSlug || title);
    const duplicate = skinDefaultCategories().some(category => category.slug === slug) ||
      (skinBuilderConfig.customCategories || []).some(category => String(category.slug) === slug);
    if (!slug || duplicate) return skinBuilderMessage("That category address already exists. Choose another name or URL slug.", "error");
    const image = String(document.getElementById("skinQuickImage")?.value || "").trim();
    if (image && (typeof validURL !== "function" || !validURL(image) || !/^https:\/\//i.test(image))) {
      return skinBuilderMessage("Category images must use a valid HTTPS URL.", "error");
    }
    const groupCount = (skinBuilderConfig.customCategories || []).filter(category => normalizeDepartment(category.department || inferDepartment(category)) === department).length;
    skinHistoryCapture();
    skinBuilderConfig.customCategories = Array.isArray(skinBuilderConfig.customCategories) ? skinBuilderConfig.customCategories : [];
    skinBuilderConfig.customCategories.push({
      id: slug, slug, name: title,
      description: String(document.getElementById("skinQuickDescription")?.value || "").trim(),
      image, department,
      navigationVisible: document.getElementById("skinQuickNavigationVisible")?.checked !== false,
      homeFeatured: document.getElementById("skinQuickHomeFeatured")?.checked === true,
      sortOrder: groupCount + 1
    });
    closeSkinQuickAdd();
    skinStudioSelection = { type: "category", id: slug };
    skinMarkDirty("Subcategory created in the draft. It has not been added as a separate top-level navigation link.");
    switchSkinStudioTab("categories");
    renderSkinSelectedInspector();
    renderSkinLibrary();
    void saveSkinStudioChangeImmediately("Subcategory created and saved to the Women’s Fashion draft. Publish when ready.");
  };

  const originalUpdateSkinCategory = updateSkinCategory;
  updateSkinCategory = function (slug, key, value) {
    const category = (skinBuilderConfig?.customCategories || []).find(item => String(item.slug) === String(slug));
    if (!category) return originalUpdateSkinCategory(slug, key, value);
    skinHistoryCapture();
    if (key === "navigationVisible" || key === "homeFeatured") category[key] = !!value;
    else if (key === "sortOrder") category[key] = Math.max(1, Math.min(999, Number(value) || 1));
    else if (key === "department") category[key] = normalizeDepartment(value);
    else category[key] = String(value ?? "");
    skinMarkDirty("Category placement changed in the draft.");
    renderSkinLibrary();
    queueSkinStudioPreview();
  };

  const originalRenderSkinSelectedInspector = renderSkinSelectedInspector;
  renderSkinSelectedInspector = function () {
    originalRenderSkinSelectedInspector();
    const root = document.getElementById("skinSelectedInspector");
    const selection = skinStudioSelection || {};
    if (!root) return;
    if (selection.type === "category") {
      const category = (skinBuilderConfig?.customCategories || []).find(item => String(item.slug) === String(selection.id));
      if (!category) return;
      const department = normalizeDepartment(category.department || inferDepartment(category));
      root.insertAdjacentHTML("beforeend",
        '<section class="nv-taxonomy-placement"><h4>Store placement</h4><p>Control where this subcategory belongs. It is not automatically promoted to the homepage.</p>' +
        '<label class="nv-taxonomy-field">Department<select onchange="updateSkinCategory(' + jsonArg(category.slug) + ',\'department\',this.value)">' +
        departments.map(item => '<option value="' + safe(item.id) + '" ' + (item.id === department ? "selected" : "") + '>' + safe(item.label) + '</option>').join("") +
        '</select></label>' +
        '<label><input type="checkbox" ' + (category.navigationVisible !== false ? "checked" : "") + ' onchange="updateSkinCategory(' + jsonArg(category.slug) + ',\'navigationVisible\',this.checked)"> Include in its department menu</label>' +
        '<label><input type="checkbox" ' + (category.homeFeatured === true ? "checked" : "") + ' onchange="updateSkinCategory(' + jsonArg(category.slug) + ',\'homeFeatured\',this.checked)"> Eligible for a homepage feature</label>' +
        '<label class="nv-taxonomy-field">Display order<input type="number" min="1" max="999" value="' + safe(category.sortOrder || 1) + '" onchange="updateSkinCategory(' + jsonArg(category.slug) + ',\'sortOrder\',this.value)"></label>' +
        '</section>');
    } else if (selection.type === "default-category") {
      const category = skinDefaultCategories().find(item => String(item.slug) === String(selection.id));
      if (!category) return;
      root.insertAdjacentHTML("beforeend",
        '<div class="nv-taxonomy-readonly"><b>' + safe(deptLabel(category.department)) + '</b><br>This is a built-in product category. Products can be assigned to it from the product inspector. Collections remain separate curated groups.</div>');
    }
  };

  // Keep the category workspace in sync with tab changes and initial editor load.
  if (typeof skinStudioTab !== "undefined" && skinStudioTab === "categories") renderSkinLibrary();
})();