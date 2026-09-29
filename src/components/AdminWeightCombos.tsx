import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../firebase';
import { 
  collection, onSnapshot, doc, setDoc, deleteDoc 
} from 'firebase/firestore';
import { WeightComboGroup, WeightComboTier, Product, Settings, Category } from '../types';
import { initialWeightCombos } from '../data/defaultWeightCombos';
import { initialProducts, initialCategories } from '../data/defaultCatalog';
import { 
  Scale, Plus, Trash2, Edit2, Check, X, AlertCircle, 
  Sparkles, Utensils, Info, CheckCircle2, ChevronRight,
  TrendingDown, ArrowUpDown, Search, Image as ImageIcon, Upload,
  Filter, Layers
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, cleanFirestoreData } from '../lib/utils';
import { toast } from 'sonner';

interface AdminWeightCombosProps {
  settings: Settings;
  products?: Product[];
  categories?: Category[];
}

export default function AdminWeightCombos({ settings, products = [], categories = [] }: AdminWeightCombosProps) {
  const [comboGroups, setComboGroups] = useState<WeightComboGroup[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal states for adding/editing a tier
  const [editingGroup, setEditingGroup] = useState<WeightComboGroup | null>(null);
  const [editingTier, setEditingTier] = useState<{ groupId: string; tier?: WeightComboTier } | null>(null);
  const [tierQty, setTierQty] = useState<number>(10);
  const [tierPrice, setTierPrice] = useState<string>('180,00');
  const [tierOldPrice, setTierOldPrice] = useState<string>('');
  const [tierDesc, setTierDesc] = useState<string>('');
  const [tierShowUnitPriceBadge, setTierShowUnitPriceBadge] = useState<boolean>(true);
  const [tierImage, setTierImage] = useState<string>('');

  const handleTierImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 8 * 1024 * 1024) {
        toast.error('A imagem deve ter no máximo 8MB.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.src = reader.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const MAX_WIDTH = 600;
          const MAX_HEIGHT = 600;
          
          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }
          
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          const compressedBase64 = canvas.toDataURL('image/jpeg', 0.6);
          setTierImage(compressedBase64);
          toast.success('Imagem carregada com sucesso!');
        };
      };
      reader.readAsDataURL(file);
    }
  };

  // Modal state for adding/editing a weight group
  const [isAddingGroupModal, setIsAddingGroupModal] = useState(false);
  const [groupWeight, setGroupWeight] = useState('');
  const [groupTitle, setGroupTitle] = useState('');
  const [groupDescription, setGroupDescription] = useState('');

  // Search filter for dish picker in allowed dishes modal
  const [dishSearch, setDishSearch] = useState('');
  const [dishPickerGroupId, setDishPickerGroupId] = useState<string | null>(null);

  const currencySymbol = settings.currency === 'USD' ? '$' : 'R$';

  // Helpers to preserve data even before Firebase rules are deployed
  const saveToLocalCache = (groups: WeightComboGroup[]) => {
    try {
      localStorage.setItem('cached_combos_gramatura_v1', JSON.stringify(groups));
    } catch (e) {
      console.warn('LocalStorage error:', e);
    }
  };

  // Real-time synchronization with Firestore
  useEffect(() => {
    // Try restoring from local cache immediately so user never sees empty screen
    try {
      const cached = localStorage.getItem('cached_combos_gramatura_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setComboGroups(parsed);
          setLoading(false);
        }
      }
    } catch (e) {}

    const unsub = onSnapshot(collection(db, 'combos_gramatura'), (snapshot) => {
      if (snapshot.empty) {
        // First time initialization: seed initialWeightCombos
        seedInitialCombos();
      } else {
        const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as WeightComboGroup));
        list.sort((a, b) => (a.order || 0) - (b.order || 0));
        setComboGroups(list);
        saveToLocalCache(list);
        setLoading(false);
      }
    }, (err) => {
      console.error('Erro ao escutar combos por gramatura no Firestore:', err);
      // Fallback to cache or initial
      const cached = localStorage.getItem('cached_combos_gramatura_v1');
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setComboGroups(parsed);
            setLoading(false);
            return;
          }
        } catch (e) {}
      }
      setComboGroups(initialWeightCombos);
      setLoading(false);
    });

    return () => unsub();
  }, []);

  const seedInitialCombos = async () => {
    try {
      for (const group of initialWeightCombos) {
        await setDoc(doc(db, 'combos_gramatura', group.id), cleanFirestoreData(group), { merge: true });
      }
    } catch (e) {
      console.warn('Erro ao inicializar combos padrão no Firestore:', e);
      setComboGroups(initialWeightCombos);
      saveToLocalCache(initialWeightCombos);
      setLoading(false);
    }
  };

  const handleSaveGroup = async (group: WeightComboGroup) => {
    // Optimistic local update
    const updated = comboGroups.map(g => g.id === group.id ? group : g);
    setComboGroups(updated);
    saveToLocalCache(updated);

    try {
      await setDoc(doc(db, 'combos_gramatura', group.id), cleanFirestoreData(group), { merge: true });
      toast.success(`Gramatura ${group.weight} atualizada com sucesso!`);
    } catch (e: any) {
      console.error(e);
      if (e?.code === 'permission-denied') {
        toast.success(`Gramatura ${group.weight} salva! (Atualize as Regras no Firebase Console para sincronizar com clientes)`);
      } else {
        toast.success(`Gramatura ${group.weight} atualizada localmente.`);
      }
    }
  };

  const handleDeleteGroup = async (groupId: string, weight: string) => {
    if (!window.confirm(`Tem certeza que deseja excluir toda a categoria de combos de ${weight}?`)) return;
    
    // Optimistic local update
    const updated = comboGroups.filter(g => g.id !== groupId);
    setComboGroups(updated);
    saveToLocalCache(updated);

    try {
      await deleteDoc(doc(db, 'combos_gramatura', groupId));
      toast.success(`Combos de ${weight} removidos.`);
    } catch (e) {
      console.error(e);
      toast.success(`Combos de ${weight} removidos localmente.`);
    }
  };

  const handleCreateNewGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanW = groupWeight.trim();
    if (!cleanW) {
      toast.error('Informe o peso (ex: 250g, 400g).');
      return;
    }

    const id = `combo-peso-${cleanW.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now()}`;
    const newGroup: WeightComboGroup = {
      id,
      weight: cleanW,
      title: groupTitle.trim() || `Combos ${cleanW}`,
      description: groupDescription.trim() || `Marmitas no tamanho ideal de ${cleanW}`,
      isActive: true,
      order: comboGroups.length + 1,
      allowedProductIds: [],
      tiers: [
        {
          id: `tier-${Date.now()}-10`,
          quantity: 10,
          price: 180,
          unitPrice: 18,
          description: `R$ 18 cada • total R$ 180`,
          isActive: true
        },
        {
          id: `tier-${Date.now()}-20`,
          quantity: 20,
          price: 340,
          unitPrice: 17,
          description: `R$ 17 cada • total R$ 340`,
          isActive: true
        }
      ]
    };

    // Optimistic local update
    const updated = [...comboGroups, newGroup];
    setComboGroups(updated);
    saveToLocalCache(updated);
    setIsAddingGroupModal(false);
    setGroupWeight('');
    setGroupTitle('');
    setGroupDescription('');

    try {
      await setDoc(doc(db, 'combos_gramatura', id), cleanFirestoreData(newGroup));
      toast.success(`Nova gramatura ${cleanW} criada com sucesso!`);
    } catch (err: any) {
      console.error(err);
      if (err?.code === 'permission-denied') {
        toast.success(`Nova gramatura ${cleanW} criada! (Atualize as Regras no Firebase Console)`);
      } else {
        toast.success(`Nova gramatura ${cleanW} criada localmente.`);
      }
    }
  };

  // Open modal to add or edit tier
  const openTierModal = (groupId: string, tier?: WeightComboTier) => {
    setEditingTier({ groupId, tier });
    if (tier) {
      setTierQty(tier.quantity);
      setTierPrice(tier.price.toFixed(2).replace('.', ','));
      setTierOldPrice(tier.oldPrice ? tier.oldPrice.toFixed(2).replace('.', ',') : '');
      setTierDesc(tier.description || '');
      setTierShowUnitPriceBadge(tier.showUnitPriceBadge !== false);
      setTierImage(tier.image || '');
    } else {
      setTierQty(30);
      setTierPrice('480,00');
      setTierOldPrice('');
      setTierDesc('');
      setTierShowUnitPriceBadge(true);
      setTierImage('');
    }
  };

  const handleSaveTier = async () => {
    if (!editingTier) return;
    const group = comboGroups.find(g => g.id === editingTier.groupId);
    if (!group) return;

    const parsedPrice = parseFloat(tierPrice.replace(/\./g, '').replace(',', '.')) || 0;
    const parsedOldPrice = tierOldPrice.trim() ? (parseFloat(tierOldPrice.replace(/\./g, '').replace(',', '.')) || 0) : undefined;
    const qty = Number(tierQty) || 1;

    if (parsedPrice <= 0) {
      toast.error('Informe um valor válido para o combo.');
      return;
    }

    const calculatedUnitPrice = Number((parsedPrice / qty).toFixed(2));
    const finalDesc = tierDesc.trim(); // Se apagado ou vazio, fica vazio. Não força texto pré-definido.
    const finalImage = tierImage.trim() || undefined;

    let updatedTiers = [...(group.tiers || [])];

    if (editingTier.tier) {
      // Edit existing tier
      updatedTiers = updatedTiers.map(t => {
        if (t.id === editingTier.tier!.id) {
          return {
            ...t,
            quantity: qty,
            price: parsedPrice,
            oldPrice: parsedOldPrice,
            unitPrice: calculatedUnitPrice,
            description: finalDesc,
            showUnitPriceBadge: tierShowUnitPriceBadge,
            image: finalImage
          };
        }
        return t;
      });
    } else {
      // Add new tier (e.g. Combo 30)
      const newT: WeightComboTier = {
        id: `tier-${group.weight.replace(/[^a-z0-9]/gi, '')}-${qty}-${Date.now()}`,
        quantity: qty,
        price: parsedPrice,
        oldPrice: parsedOldPrice,
        unitPrice: calculatedUnitPrice,
        description: finalDesc,
        showUnitPriceBadge: tierShowUnitPriceBadge,
        image: finalImage,
        isActive: true
      };
      updatedTiers.push(newT);
    }

    // Sort tiers by quantity
    updatedTiers.sort((a, b) => a.quantity - b.quantity);

    const updatedGroup = {
      ...group,
      tiers: updatedTiers
    };

    // Optimistic local update so UI updates immediately and never blocks
    const newComboGroups = comboGroups.map(g => g.id === group.id ? updatedGroup : g);
    setComboGroups(newComboGroups);
    saveToLocalCache(newComboGroups);
    setEditingTier(null);

    try {
      await setDoc(doc(db, 'combos_gramatura', group.id), cleanFirestoreData(updatedGroup), { merge: true });
      toast.success(`Pacote de Combo ${qty} marmitas salvo com sucesso!`);
    } catch (err: any) {
      console.error('Firestore save error:', err);
      if (err?.code === 'permission-denied') {
        toast.success(`Pacote de ${qty} marmitas salvo localmente! (Atualize as Regras no Firebase Console)`);
      } else {
        toast.success(`Pacote de ${qty} marmitas salvo localmente.`);
      }
    }
  };

  const handleDeleteTier = async (groupId: string, tierId: string) => {
    const group = comboGroups.find(g => g.id === groupId);
    if (!group) return;
    if (!window.confirm('Excluir este pacote de combo?')) return;

    const updatedTiers = group.tiers.filter(t => t.id !== tierId);
    const updatedGroup = { ...group, tiers: updatedTiers };

    const newComboGroups = comboGroups.map(g => g.id === group.id ? updatedGroup : g);
    setComboGroups(newComboGroups);
    saveToLocalCache(newComboGroups);

    try {
      await setDoc(doc(db, 'combos_gramatura', group.id), cleanFirestoreData(updatedGroup), { merge: true });
      toast.success('Combo removido.');
    } catch (e: any) {
      console.error(e);
      toast.success('Combo removido localmente.');
    }
  };

  const handleToggleTier = async (groupId: string, tierId: string) => {
    const group = comboGroups.find(g => g.id === groupId);
    if (!group) return;

    const updatedTiers = group.tiers.map(t => t.id === tierId ? { ...t, isActive: !t.isActive } : t);
    const updatedGroup = { ...group, tiers: updatedTiers };

    const newComboGroups = comboGroups.map(g => g.id === group.id ? updatedGroup : g);
    setComboGroups(newComboGroups);
    saveToLocalCache(newComboGroups);

    try {
      await setDoc(doc(db, 'combos_gramatura', group.id), cleanFirestoreData(updatedGroup), { merge: true });
    } catch (e) {
      console.error(e);
    }
  };

  // Real-time synchronization for products and categories from Firestore (independent and resilient)
  const [dbProducts, setDbProducts] = useState<Product[]>([]);
  const [dbCategories, setDbCategories] = useState<Category[]>([]);

  useEffect(() => {
    const unsubProducts = onSnapshot(collection(db, 'produtos'), (snapshot) => {
      if (!snapshot.empty) {
        const fetched = snapshot.docs.map(doc => {
          const data = doc.data() as Product;
          const matchingInitial = initialProducts.find(ip => ip.title.trim().toLowerCase() === data.title?.trim().toLowerCase() || ip.id === doc.id);
          const image = data.image || matchingInitial?.image || '';
          return { id: doc.id, ...data, image } as Product;
        });
        if (fetched.length > 0) {
          setDbProducts(fetched);
        }
      }
    }, (err) => {
      console.warn('AdminWeightCombos: Erro ao sincronizar produtos do Firestore:', err);
    });

    const unsubCategories = onSnapshot(collection(db, 'categorias'), (snapshot) => {
      if (!snapshot.empty) {
        const fetched = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as Category);
        if (fetched.length > 0) {
          setDbCategories(fetched);
        }
      }
    }, (err) => {
      console.warn('AdminWeightCombos: Erro ao sincronizar categorias do Firestore:', err);
    });

    return () => {
      unsubProducts();
      unsubCategories();
    };
  }, []);

  // Merge Firestore products with props or initialCatalog fallback
  const allCatalogProducts = useMemo(() => {
    if (dbProducts && dbProducts.length > 0) return dbProducts;
    if (products && products.length > 0) return products;
    return initialProducts;
  }, [dbProducts, products]);

  // Merge Firestore categories with props or initialCategories fallback
  const allCategories = useMemo(() => {
    if (dbCategories && dbCategories.length > 0) return dbCategories;
    if (categories && categories.length > 0) return categories;
    return initialCategories;
  }, [dbCategories, categories]);

  // Dish Picker management & filters
  const [dishFilterType, setDishFilterType] = useState<'individual' | 'all'>('individual');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');

  const isDishActive = (p: Product) => p.isActive !== false && (p.isActive as any) !== 'false' && (p.isActive as any) !== 0;

  // Active individual dishes (default recommended: individual meals)
  const individualDishes = useMemo(() => {
    return allCatalogProducts.filter(p => isDishActive(p) && !p.isCombo && !(p.comboQuantity && p.comboQuantity > 1));
  }, [allCatalogProducts]);

  // If there are no individual dishes under the strict filter, automatically fallback to all catalog products
  const isAutoFallback = individualDishes.length === 0 && allCatalogProducts.length > 0;
  const effectiveFilterType = isAutoFallback ? 'all' : dishFilterType;

  // Available base dishes to pick from
  const baseDishes = useMemo(() => {
    if (effectiveFilterType === 'all') {
      return allCatalogProducts;
    }
    return individualDishes;
  }, [effectiveFilterType, allCatalogProducts, individualDishes]);

  // Dishes filtered by category and search query
  const displayedDishes = useMemo(() => {
    return baseDishes.filter(dish => {
      const q = dishSearch.trim().toLowerCase();
      const matchesSearch = !q || 
        dish.title.toLowerCase().includes(q) ||
        (dish.description && dish.description.toLowerCase().includes(q));
      const matchesCategory = selectedCategoryFilter === 'all' || dish.categoryId === selectedCategoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [baseDishes, dishSearch, selectedCategoryFilter]);

  const currentDishPickerGroup = comboGroups.find(g => g.id === dishPickerGroupId);
  const isCurrentGroupRestricted = Boolean(
    currentDishPickerGroup?.hasDishRestriction ?? 
    (currentDishPickerGroup?.allowedProductIds && currentDishPickerGroup.allowedProductIds.length > 0)
  );

  const setDishPickerMode = async (restrict: boolean) => {
    if (!currentDishPickerGroup) return;

    let updatedAllowed = currentDishPickerGroup.allowedProductIds || [];
    if (restrict && updatedAllowed.length === 0) {
      // Quando ativa o modo de selecionar pratos e não havia nada definido,
      // inicia com todos os pratos marcados para facilitar desmarcar o que não quiser
      updatedAllowed = baseDishes.map(p => p.id);
    } else if (!restrict) {
      updatedAllowed = [];
    }

    const updatedGroup: WeightComboGroup = {
      ...currentDishPickerGroup,
      hasDishRestriction: restrict,
      allowedProductIds: updatedAllowed
    };

    // Atualização otimista imediata na tela
    setComboGroups(prev => prev.map(g => g.id === currentDishPickerGroup.id ? updatedGroup : g));

    try {
      await setDoc(doc(db, 'combos_gramatura', currentDishPickerGroup.id), cleanFirestoreData(updatedGroup), { merge: true });
      toast.success(restrict 
        ? 'Modo de seleção ativado! Marque ou desmarque os pratos abaixo.' 
        : 'Todos os pratos ativos estão liberados para este combo!'
      );
    } catch (e) {
      console.error(e);
      toast.error('Erro ao salvar no banco de dados.');
    }
  };

  const handleSelectAllDishes = async (selectAll: boolean) => {
    if (!currentDishPickerGroup) return;

    const updatedAllowed = selectAll ? baseDishes.map(p => p.id) : [];
    const updatedGroup: WeightComboGroup = {
      ...currentDishPickerGroup,
      hasDishRestriction: true,
      allowedProductIds: updatedAllowed
    };

    setComboGroups(prev => prev.map(g => g.id === currentDishPickerGroup.id ? updatedGroup : g));

    try {
      await setDoc(doc(db, 'combos_gramatura', currentDishPickerGroup.id), cleanFirestoreData(updatedGroup), { merge: true });
      toast.success(selectAll ? 'Todos os pratos foram marcados!' : 'Todos os pratos foram desmarcados.');
    } catch (e) {
      console.error(e);
      toast.error('Erro ao salvar no banco de dados.');
    }
  };

  const toggleProductForGroup = async (productId: string) => {
    if (!currentDishPickerGroup) return;

    const currentlyRestricted = Boolean(
      currentDishPickerGroup.hasDishRestriction ?? 
      (currentDishPickerGroup.allowedProductIds && currentDishPickerGroup.allowedProductIds.length > 0)
    );

    let updated: string[];
    if (!currentlyRestricted) {
      // Se estava no modo "todos liberados" e o usuário clicou em um prato,
      // ativa o modo restrito selecionando todos EXCETO o clicado
      updated = baseDishes.map(p => p.id).filter(id => id !== productId);
    } else {
      const current = currentDishPickerGroup.allowedProductIds || [];
      if (current.includes(productId)) {
        updated = current.filter(id => id !== productId);
      } else {
        updated = [...current, productId];
      }
    }

    const updatedGroup: WeightComboGroup = {
      ...currentDishPickerGroup,
      hasDishRestriction: true,
      allowedProductIds: updated
    };

    setComboGroups(prev => prev.map(g => g.id === currentDishPickerGroup.id ? updatedGroup : g));

    try {
      await setDoc(doc(db, 'combos_gramatura', currentDishPickerGroup.id), cleanFirestoreData(updatedGroup), { merge: true });
    } catch (e) {
      console.error(e);
    }
  };

  const parsedCurrentPrice = parseFloat(tierPrice.replace(/\./g, '').replace(',', '.')) || 0;
  const calculatedLiveUnitPrice = (parsedCurrentPrice > 0 && tierQty > 0) ? (parsedCurrentPrice / tierQty).toFixed(2).replace('.', ',') : '0,00';

  // Currency mask handler for comma formatting
  const handleTierPriceChange = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (!digits) {
      setTierPrice('');
      return;
    }
    const numericValue = parseInt(digits, 10) / 100;
    const formatted = numericValue.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    setTierPrice(formatted);
  };

  const handleTierOldPriceChange = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (!digits) {
      setTierOldPrice('');
      return;
    }
    const numericValue = parseInt(digits, 10) / 100;
    const formatted = numericValue.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    setTierOldPrice(formatted);
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Header Banner */}
      <div className="p-6 md:p-8 rounded-2xl bg-gradient-to-r from-amber-900 via-amber-800 to-amber-950 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-200 text-xs font-bold uppercase tracking-wider">
              <Scale size={14} className="text-amber-300" />
              <span>Novo Modelo de Vendas • Tabela de Gramatura</span>
            </div>
            <h2 
              className="text-2xl md:text-3xl font-serif font-black tracking-tight text-white !text-white"
              style={{ color: '#ffffff' }}
            >
              Combos por Gramatura (Peso Fechado)
            </h2>
            <p className="text-sm md:text-base text-amber-100/90 max-w-2xl font-light">
              Pacotes de marmitas escalonados por peso (250g, 350g, 500g) com valor fixo progressivo (10, 20 ou 30 marmitas). O cliente escolhe apenas os sabores diretamente dos pratos já cadastrados!
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setGroupWeight('');
              setGroupTitle('');
              setGroupDescription('');
              setIsAddingGroupModal(true);
            }}
            className="flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 font-black text-sm shadow-lg hover:shadow-xl transition-all active:scale-95 shrink-0 cursor-pointer"
          >
            <Plus size={18} strokeWidth={2.5} />
            <span>+ Nova Gramatura / Peso</span>
          </button>
        </div>

        {/* Decorative background accents */}
        <div className="absolute right-0 bottom-0 translate-x-12 translate-y-12 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Info Card with Explanation of Larissa's Model */}
      <div className="p-4 bg-amber-50/80 rounded-xl border border-amber-200/80 flex items-start gap-3 text-xs text-amber-900 leading-relaxed">
        <Info size={18} className="shrink-0 text-amber-700 mt-0.5" />
        <div>
          <p className="font-bold text-amber-950 mb-0.5">
            Como funciona este modelo de vendas no cardápio do cliente:
          </p>
          <p>
            O cliente seleciona o pacote fechado (ex: <strong>Combo 10 (250g) por {currencySymbol} 180,00</strong>). Ele não paga adicionais por prato nem precisa escolher o tamanho individual de cada refeição: a gramatura já fica travada em 250g e o valor é fechado. Ele só vai adicionando as quantidades dos sabores que mais gosta até completar o limite exato de marmitas do combo.
          </p>
        </div>
      </div>

      {/* List of Weight Groups */}
      <div className="space-y-6">
        {loading ? (
          <div className="p-12 text-center text-gray-500 font-medium bg-white rounded-2xl border border-gray-200">
            Carregando tabela de gramaturas...
          </div>
        ) : comboGroups.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-2xl border-2 border-dashed border-gray-300 space-y-4">
            <Scale size={48} className="mx-auto text-gray-300" />
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-gray-800">Nenhum peso cadastrado</h3>
              <p className="text-sm text-gray-500">Clique no botão abaixo para carregar os pesos iniciais ou criar uma nova gramatura.</p>
            </div>
            <button
              onClick={seedInitialCombos}
              className="px-4 py-2 bg-amber-600 text-white text-xs font-bold rounded-xl shadow-xs hover:bg-amber-700"
            >
              Restaurar Tabela Padrão (250g, 350g, 500g)
            </button>
          </div>
        ) : (
          comboGroups.map((group) => {
            const isExplicitlyRestricted = Boolean(group.hasDishRestriction);
            const restrictedDishCount = (group.allowedProductIds || []).length;
            const hasDishesSelected = isExplicitlyRestricted && restrictedDishCount > 0;
            return (
              <div 
                key={group.id}
                className={cn(
                  "bg-white rounded-2xl border-2 transition-all shadow-xs overflow-hidden",
                  group.isActive ? "border-gray-200 hover:border-amber-400" : "border-gray-200 opacity-60 bg-gray-50/50"
                )}
              >
                {/* Group Card Header */}
                <div className="p-5 md:p-6 bg-neutral-50/80 border-b border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center font-serif font-black text-amber-900 text-base shrink-0 shadow-xs">
                      {group.weight}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-bold text-gray-900 font-serif">
                          {group.title || `Combos ${group.weight}`}
                        </h3>
                        <span className={cn(
                          "text-[10px] font-black uppercase px-2 py-0.5 rounded-full border",
                          group.isActive 
                            ? "bg-emerald-100 text-emerald-800 border-emerald-300" 
                            : "bg-gray-200 text-gray-600 border-gray-300"
                        )}>
                          {group.isActive ? 'Ativo no Cardápio' : 'Inativo'}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {group.description || `Marmitas preparadas no padrão de ${group.weight}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Dish Picker button */}
                    <button
                      type="button"
                      onClick={() => setDishPickerGroupId(group.id)}
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer",
                        isExplicitlyRestricted
                          ? (hasDishesSelected 
                              ? "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100" 
                              : "bg-amber-100/70 text-amber-950 border-amber-400 hover:bg-amber-200")
                          : "bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100"
                      )}
                      title="Definir quais pratos do cardápio podem ser escolhidos neste combo"
                    >
                      {isExplicitlyRestricted ? (
                        hasDishesSelected ? (
                          <>
                            <Utensils size={14} className="text-amber-700" />
                            <span>{restrictedDishCount} prato(s) liberados</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle size={14} className="text-amber-800" />
                            <span>0 pratos (Clique p/ selecionar)</span>
                          </>
                        )
                      ) : (
                        <>
                          <CheckCircle2 size={14} className="text-emerald-600" />
                          <span>Todos os pratos liberados</span>
                        </>
                      )}
                    </button>

                    {/* Toggle Active Switch */}
                    <button
                      type="button"
                      onClick={() => handleSaveGroup({ ...group, isActive: !group.isActive })}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer",
                        group.isActive 
                          ? "bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100" 
                          : "bg-gray-100 text-gray-600 border-gray-300 hover:bg-gray-200"
                      )}
                    >
                      {group.isActive ? 'Desativar Peso' : 'Ativar Peso'}
                    </button>

                    {/* Delete Weight Group */}
                    <button
                      type="button"
                      onClick={() => handleDeleteGroup(group.id, group.weight)}
                      className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                      title="Excluir esta gramatura"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                {/* Group Content: Tiers List */}
                <div className="p-5 md:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                      <span>🏷️ Pacotes Disponíveis para {group.weight}:</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => openTierModal(group.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 hover:text-amber-950 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3 py-1.5 rounded-lg transition-all cursor-pointer"
                    >
                      <Plus size={14} strokeWidth={2.5} />
                      <span>+ Adicionar Pacote (ex: Combo 30)</span>
                    </button>
                  </div>

                  {/* Tiers Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {group.tiers && group.tiers.map((tier) => {
                      const unitPriceVal = tier.unitPrice || (tier.price / tier.quantity);
                      const hasOldPrice = Boolean(tier.oldPrice && tier.oldPrice > tier.price);

                      return (
                        <div
                          key={tier.id}
                          className={cn(
                            "p-4 rounded-xl border-2 transition-all relative flex flex-col justify-between gap-3",
                            tier.isActive 
                              ? "bg-amber-50/40 border-amber-200 hover:border-amber-400 hover:shadow-sm" 
                              : "bg-gray-50 border-gray-200 opacity-60"
                          )}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                {tier.image ? (
                                  <img
                                    src={tier.image}
                                    alt={`Combo ${tier.quantity}`}
                                    className="w-11 h-11 rounded-lg object-cover border border-amber-300/80 shadow-2xs shrink-0"
                                  />
                                ) : (
                                  <div className="w-11 h-11 rounded-lg bg-amber-100/60 border border-amber-200 flex items-center justify-center text-amber-800 text-xs shrink-0 font-bold">
                                    🍽️
                                  </div>
                                )}
                                <div>
                                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 bg-amber-100/90 border border-amber-300 px-2 py-0.5 rounded-md">
                                    {group.weight}
                                  </span>
                                  <h4 className="text-base font-black text-gray-900 mt-1 font-serif">
                                    Combo {tier.quantity} Marmitas
                                  </h4>
                                </div>
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openTierModal(group.id, tier)}
                                  className="p-1 text-gray-400 hover:text-amber-800 hover:bg-amber-100 rounded-md transition-all cursor-pointer"
                                  title="Editar valores deste combo"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTier(group.id, tier.id)}
                                  className="p-1 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-all cursor-pointer"
                                  title="Excluir este combo"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>

                            {/* Prices Display */}
                            <div className="mt-3 space-y-0.5">
                              {hasOldPrice && (
                                <span className="text-xs line-through text-gray-400 font-bold block">
                                  De {currencySymbol} {tier.oldPrice!.toFixed(2).replace('.', ',')}
                                </span>
                              )}
                              <div className="flex items-baseline gap-2">
                                <span className="text-2xl font-black text-gray-900 font-serif">
                                  {currencySymbol} {tier.price.toFixed(2).replace('.', ',')}
                                </span>
                                {tier.showUnitPriceBadge !== false && (
                                  <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                                    {currencySymbol} {unitPriceVal.toFixed(2).replace('.', ',')}/unid
                                  </span>
                                )}
                              </div>
                              {tier.description ? (
                                <p className="text-[11px] text-gray-600 font-medium mt-0.5">
                                  {tier.description}
                                </p>
                              ) : (
                                <p className="text-[10px] text-gray-400 italic mt-0.5">
                                  (Sem frase auxiliar)
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Footer of Tier Card */}
                          <div className="pt-2 border-t border-amber-200/60 flex items-center justify-between text-xs">
                            <span className={cn(
                              "text-[10px] font-bold",
                              tier.isActive ? "text-emerald-700" : "text-gray-400"
                            )}>
                              {tier.isActive ? '● Visível no cardápio' : '○ Oculto'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleToggleTier(group.id, tier.id)}
                              className="text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
                            >
                              {tier.isActive ? 'Desativar' : 'Ativar'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* MODAL: Adicionar / Editar Pacote (Tier - ex: Combo 10, 20, 30...) */}
      <AnimatePresence>
        {editingTier && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-gray-200"
            >
              <div className="p-5 bg-gradient-to-r from-amber-900 to-amber-800 text-white flex items-center justify-between shrink-0">
                <div>
                  <h3 
                    className="font-serif font-black text-xl tracking-wide !text-white"
                    style={{ color: '#ffffff' }}
                  >
                    {editingTier.tier ? 'Editar Pacote de Combo' : 'Novo Pacote de Combo'}
                  </h3>
                  <p 
                    className="text-xs font-medium mt-0.5 !text-white"
                    style={{ color: '#ffffff' }}
                  >
                    Defina a quantidade de marmitas e o valor total fechado
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingTier(null)}
                  className="p-2 text-white/90 hover:text-white hover:bg-white/20 rounded-xl transition-all cursor-pointer"
                  style={{ color: '#ffffff' }}
                  title="Fechar"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {/* Quantidade de marmitas */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-800 flex items-center justify-between">
                    <span>Quantidade de Marmitas no Combo *</span>
                    <span className="text-[10px] text-gray-500 font-normal">Ex: 10, 20, 30</span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="2"
                      max="100"
                      value={tierQty}
                      onChange={(e) => setTierQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-sm font-bold focus:ring-2 focus:ring-amber-500 outline-hidden"
                      placeholder="10"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                      marmitas
                    </span>
                  </div>
                </div>

                {/* Preço Total do Combo */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-800 flex items-center justify-between">
                    <span>Preço Total Fechado ({currencySymbol}) *</span>
                    <span className="text-[10px] text-gray-500 font-normal">Valor cobrado no final</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-gray-400 text-xs">
                      {currencySymbol}
                    </span>
                    <input
                      type="text"
                      value={tierPrice}
                      onChange={(e) => handleTierPriceChange(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-sm font-bold text-gray-900 focus:ring-2 focus:ring-amber-500 outline-hidden"
                      placeholder="0,00"
                    />
                  </div>
                </div>

                {/* Preço Original Riscado (Promoção) */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-800 flex items-center justify-between">
                    <span>Preço Original Riscado (De {currencySymbol}) (Opcional)</span>
                    <span className="text-[10px] text-amber-700 font-bold uppercase">Promoção</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-gray-400 text-xs">
                      {currencySymbol}
                    </span>
                    <input
                      type="text"
                      value={tierOldPrice}
                      onChange={(e) => handleTierOldPriceChange(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-sm font-bold text-gray-600 focus:ring-2 focus:ring-amber-500 outline-hidden"
                      placeholder="0,00 (Opcional)"
                    />
                  </div>
                </div>

                {/* Live Preview of Unit Price + Checkbox de exibição */}
                <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-950">Preço por marmita calculado:</span>
                    <span className="text-sm font-black text-amber-900 font-serif">
                      {currencySymbol} {calculatedLiveUnitPrice} / unidade
                    </span>
                  </div>
                  <label className="flex items-center gap-2 pt-1.5 border-t border-amber-200/70 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={tierShowUnitPriceBadge}
                      onChange={(e) => setTierShowUnitPriceBadge(e.target.checked)}
                      className="rounded text-amber-800 focus:ring-amber-500 w-4 h-4 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-amber-950">
                      Exibir selo com preço por marmita no topo do card (Ex: {currencySymbol} {calculatedLiveUnitPrice} / marmita)
                    </span>
                  </label>
                </div>

                {/* Descrição / Frase auxiliar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-gray-800">
                      Frase Auxiliar / Subtítulo (Opcional)
                    </label>
                    {tierDesc.trim() && (
                      <button
                        type="button"
                        onClick={() => setTierDesc('')}
                        className="text-[10px] font-bold text-red-600 hover:underline cursor-pointer"
                      >
                        Limpar texto
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={tierDesc}
                    onChange={(e) => setTierDesc(e.target.value)}
                    className="w-full px-3.5 py-2 bg-gray-50 border border-gray-300 rounded-xl text-xs text-gray-800 focus:ring-2 focus:ring-amber-500 outline-hidden"
                    placeholder="Deixe em branco para não exibir subtítulo"
                  />
                  <p className="text-[10px] text-gray-400">
                    Se você deixar vazio ou apagar, nenhuma frase auxiliar aparecerá no card nem na tela de escolha de pratos.
                  </p>
                </div>

                {/* Imagem do Combo */}
                <div className="space-y-2 pt-1 border-t border-gray-100">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                      <ImageIcon size={14} className="text-amber-800" />
                      <span>Foto / Imagem do Combo (Opcional)</span>
                    </label>
                    {tierImage && (
                      <button
                        type="button"
                        onClick={() => setTierImage('')}
                        className="text-[10px] font-bold text-red-600 hover:underline cursor-pointer"
                      >
                        Remover foto
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Preview da Imagem */}
                    <div className="w-16 h-16 rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-center overflow-hidden shrink-0 relative shadow-xs">
                      {tierImage ? (
                        <img 
                          src={tierImage} 
                          alt="Preview do combo" 
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-gray-400 p-1 text-center">
                          <ImageIcon size={22} className="mb-0.5 text-gray-300" />
                          <span className="text-[9px] leading-tight font-medium">Sem foto</span>
                        </div>
                      )}
                    </div>

                    {/* Controles de URL ou Upload */}
                    <div className="flex-1 space-y-2">
                      <input
                        type="text"
                        value={tierImage}
                        onChange={(e) => setTierImage(e.target.value)}
                        className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl text-xs text-gray-800 focus:ring-2 focus:ring-amber-500 outline-hidden"
                        placeholder="Cole o link da foto (URL) ou envie abaixo"
                      />

                      <div>
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg text-xs font-bold text-amber-900 cursor-pointer transition-colors shadow-2xs">
                          <Upload size={13} className="text-amber-700" />
                          <span>Escolher do dispositivo / Celular</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleTierImageFileChange}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                  <p className="text-[10px] text-gray-400">
                    A foto cadastrada aparecerá no card do combo no cardápio e na tela de escolha de pratos.
                  </p>
                </div>
              </div>

              <div className="p-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTier(null)}
                  className="px-4 py-2.5 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSaveTier}
                  className="px-5 py-2.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-bold shadow-md cursor-pointer flex items-center gap-1.5"
                >
                  <Check size={16} />
                  <span>Salvar Pacote</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: Criar Nova Gramatura (ex: 150g, 400g...) */}
      <AnimatePresence>
        {isAddingGroupModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-gray-200"
            >
              <form onSubmit={handleCreateNewGroup}>
                <div className="p-5 bg-gradient-to-r from-amber-900 to-amber-800 text-white flex items-center justify-between shrink-0">
                  <div>
                    <h3 
                      className="font-serif font-black text-xl tracking-wide !text-white"
                      style={{ color: '#ffffff' }}
                    >
                      Nova Gramatura / Peso
                    </h3>
                    <p 
                      className="text-xs font-medium mt-0.5 !text-white"
                      style={{ color: '#ffffff' }}
                    >
                      Cadastre uma nova faixa de peso para os combos
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddingGroupModal(false)}
                    className="p-2 text-white/90 hover:text-white hover:bg-white/20 rounded-xl transition-all cursor-pointer"
                    style={{ color: '#ffffff' }}
                    title="Fechar"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-800">
                      Identificador do Peso / Gramatura *
                    </label>
                    <input
                      type="text"
                      required
                      value={groupWeight}
                      onChange={(e) => setGroupWeight(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-sm font-bold text-gray-900 focus:ring-2 focus:ring-amber-500 outline-hidden"
                      placeholder="Ex: 400g, 200g, 150g"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-800">
                      Título de Exibição
                    </label>
                    <input
                      type="text"
                      value={groupTitle}
                      onChange={(e) => setGroupTitle(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-sm font-medium text-gray-900 focus:ring-2 focus:ring-amber-500 outline-hidden"
                      placeholder={`Ex: Combos ${groupWeight || '400g'}`}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-800">
                      Descrição / Subtítulo
                    </label>
                    <textarea
                      rows={2}
                      value={groupDescription}
                      onChange={(e) => setGroupDescription(e.target.value)}
                      className="w-full px-3.5 py-2 bg-gray-50 border border-gray-300 rounded-xl text-xs text-gray-800 focus:ring-2 focus:ring-amber-500 outline-hidden"
                      placeholder="Ex: Porções reforçadas para atletas e alta demanda de energia."
                    />
                  </div>

                  <p className="text-[11px] text-gray-500">
                    * Ao criar a gramatura, geramos automaticamente os pacotes iniciais de 10 e 20 marmitas para você personalizar os preços.
                  </p>
                </div>

                <div className="p-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingGroupModal(false)}
                    className="px-4 py-2.5 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-100 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-bold shadow-md cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus size={16} strokeWidth={2.5} />
                    <span>Criar Gramatura</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: Seletor de Pratos Permitidos para a Gramatura */}
      <AnimatePresence>
        {dishPickerGroupId && currentDishPickerGroup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden border border-gray-200 max-h-[88vh] flex flex-col"
            >
              {/* Modal Header with 100% White Title and Subtitle */}
              <div className="p-5 bg-gradient-to-r from-amber-900 to-amber-800 text-white flex items-center justify-between shrink-0">
                <div>
                  <h3 
                    id="modal-dish-picker-title"
                    className="font-serif font-black text-xl text-white tracking-wide"
                    style={{ color: '#ffffff' }}
                  >
                    Pratos Permitidos • {currentDishPickerGroup.weight}
                  </h3>
                  <p 
                    className="text-xs text-white/90 font-medium mt-0.5"
                    style={{ color: 'rgba(255, 255, 255, 0.9)' }}
                  >
                    Defina quais pratos ativos do cardápio o cliente pode escolher neste combo
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDishPickerGroupId(null)}
                  className="p-2 text-white/90 hover:text-white hover:bg-white/20 rounded-xl transition-all cursor-pointer"
                  style={{ color: '#ffffff' }}
                  title="Fechar"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Toolbar */}
              <div className="p-4 bg-gray-50 border-b border-gray-200 space-y-3 shrink-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 bg-gray-200/90 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setDishPickerMode(false)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5",
                        !isCurrentGroupRestricted
                          ? "bg-amber-800 text-white shadow-xs"
                          : "text-gray-700 hover:text-gray-950 hover:bg-white/50"
                      )}
                    >
                      <CheckCircle2 size={14} className={!isCurrentGroupRestricted ? "text-amber-300" : "text-gray-500"} />
                      <span>Todos Liberados</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDishPickerMode(true)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5",
                        isCurrentGroupRestricted
                          ? "bg-amber-800 text-white shadow-xs"
                          : "text-gray-700 hover:text-gray-950 hover:bg-white/50"
                      )}
                    >
                      <Utensils size={14} className={isCurrentGroupRestricted ? "text-amber-300" : "text-gray-500"} />
                      <span>Selecionar Pratos</span>
                    </button>
                  </div>

                  <span className="text-xs font-semibold text-gray-700">
                    {isCurrentGroupRestricted
                      ? `${(currentDishPickerGroup.allowedProductIds || []).length} de ${baseDishes.length} pratos selecionados`
                      : `Todos os ${baseDishes.length} pratos liberados`}
                  </span>
                </div>

                {/* Warning if restricted but 0 dishes selected */}
                {isCurrentGroupRestricted && (currentDishPickerGroup.allowedProductIds || []).length === 0 && (
                  <div className="p-3 bg-amber-100/80 border border-amber-300 rounded-xl flex items-center justify-between gap-2 text-xs text-amber-950">
                    <div className="flex items-center gap-2">
                      <AlertCircle size={16} className="text-amber-800 shrink-0" />
                      <span>Nenhum prato está selecionado no momento! Clique em <b>Marcar Todos</b> ou escolha os pratos abaixo.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectAllDishes(true)}
                      className="px-3 py-1 bg-amber-800 hover:bg-amber-900 text-white font-bold text-[11px] rounded-lg shrink-0 cursor-pointer shadow-xs"
                    >
                      Marcar Todos
                    </button>
                  </div>
                )}

                {/* Sub-toolbar when in "Selecionar Pratos" mode */}
                {isCurrentGroupRestricted && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-200">
                    <span className="text-[11px] text-amber-900 font-medium">
                      Marque apenas os pratos disponíveis nesta gramatura:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSelectAllDishes(true)}
                        className="px-2.5 py-1 text-[11px] font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg transition-colors cursor-pointer"
                      >
                        Marcar Todos
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectAllDishes(false)}
                        className="px-2.5 py-1 text-[11px] font-bold text-gray-700 bg-gray-200 hover:bg-gray-300 border border-gray-300 rounded-lg transition-colors cursor-pointer"
                      >
                        Desmarcar Todos
                      </button>
                    </div>
                  </div>
                )}

                {/* Filter Tabs & Category Filter */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1">
                  {/* Tabs: Individual vs All */}
                  <div className="flex items-center gap-1 bg-gray-200/80 p-0.5 rounded-lg shrink-0">
                    <button
                      type="button"
                      onClick={() => setDishFilterType('individual')}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer",
                        effectiveFilterType === 'individual'
                          ? "bg-white text-gray-900 shadow-xs"
                          : "text-gray-600 hover:text-gray-900"
                      )}
                    >
                      Pratos Principais ({individualDishes.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDishFilterType('all')}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer",
                        effectiveFilterType === 'all'
                          ? "bg-white text-gray-900 shadow-xs"
                          : "text-gray-600 hover:text-gray-900"
                      )}
                    >
                      Todos os Itens ({allCatalogProducts.length})
                    </button>
                  </div>

                  {/* Category dropdown */}
                  <div className="flex-1 sm:max-w-[200px]">
                    <select
                      value={selectedCategoryFilter}
                      onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                      aria-label="Filtrar por Categoria"
                      className="w-full py-1.5 px-2.5 bg-white border border-gray-300 rounded-lg text-xs font-semibold text-gray-700 outline-hidden focus:ring-2 focus:ring-amber-500"
                    >
                      <option value="all">Todas as Categorias</option>
                      {allCategories.map(c => {
                        const count = baseDishes.filter(d => d.categoryId === c.id).length;
                        if (count === 0) return null;
                        return (
                          <option key={c.id} value={c.id}>
                            {c.title} ({count})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                {/* Auto fallback notification */}
                {isAutoFallback && (
                  <div className="text-[11px] text-amber-900 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 flex items-center gap-1.5">
                    <Info size={12} className="text-amber-700 shrink-0" />
                    <span>Exibindo todos os produtos cadastrados no Gerenciador de Cardápio.</span>
                  </div>
                )}

                {/* Search Bar */}
                <div className="relative">
                  <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    value={dishSearch}
                    onChange={(e) => setDishSearch(e.target.value)}
                    placeholder="Buscar prato pelo nome ou descrição..."
                    className="w-full pl-9 pr-8 py-2 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-amber-500 outline-hidden"
                  />
                  {dishSearch && (
                    <button
                      type="button"
                      onClick={() => setDishSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs p-1"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>

              {/* Dish list */}
              <div className="p-4 overflow-y-auto space-y-2 flex-grow">
                {displayedDishes.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto text-gray-400">
                      <Utensils size={24} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-gray-700">
                        Nenhum prato encontrado com os filtros atuais.
                      </p>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        {allCatalogProducts.length === 0 
                          ? 'Nenhum produto cadastrado no Gerenciador de Cardápio ainda.'
                          : 'Tente limpar a busca ou selecionar outra categoria.'}
                      </p>
                    </div>
                    {(dishSearch || selectedCategoryFilter !== 'all' || effectiveFilterType === 'individual') && (
                      <button
                        type="button"
                        onClick={() => {
                          setDishSearch('');
                          setSelectedCategoryFilter('all');
                          setDishFilterType('all');
                        }}
                        className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-xs font-bold transition-all cursor-pointer"
                      >
                        Limpar Filtros e Exibir Todos ({allCatalogProducts.length})
                      </button>
                    )}
                  </div>
                ) : (
                  displayedDishes.map((dish) => {
                    const isSelected = !isCurrentGroupRestricted || (currentDishPickerGroup.allowedProductIds || []).includes(dish.id);
                    const category = allCategories.find(c => c.id === dish.categoryId);
                    const isInactive = !isDishActive(dish);

                    return (
                      <button
                        key={dish.id}
                        type="button"
                        onClick={() => toggleProductForGroup(dish.id)}
                        className={cn(
                          "w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer",
                          isSelected
                            ? "bg-amber-50/80 border-amber-400 text-gray-900 shadow-2xs"
                            : "bg-white border-gray-200 text-gray-400 hover:bg-gray-50"
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {dish.image ? (
                            <img src={dish.image} alt={dish.title} className="w-11 h-11 rounded-lg object-cover shrink-0 border border-gray-200" />
                          ) : (
                            <div className="w-11 h-11 rounded-lg bg-gray-100 flex items-center justify-center shrink-0 text-gray-400 border border-gray-200">
                              <Utensils size={18} />
                            </div>
                          )}
                          <div className="truncate">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className={cn("text-xs font-bold truncate", isSelected ? "text-gray-900" : "text-gray-500")}>
                                {dish.title}
                              </p>
                              {category && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-md bg-gray-100 text-gray-600 border border-gray-200">
                                  {category.title}
                                </span>
                              )}
                              {dish.isCombo && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-md bg-amber-100 text-amber-800 border border-amber-300">
                                  Combo
                                </span>
                              )}
                              {isInactive && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-md bg-red-100 text-red-700 border border-red-200">
                                  Inativo
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-gray-400 truncate mt-0.5">
                              {dish.description || 'Sem descrição'}
                            </p>
                            {dish.hasSizes && dish.sizes && dish.sizes.length > 0 && (
                              <p className="text-[10px] text-amber-800 font-medium truncate">
                                Gramaturas: {dish.sizes.map(s => s.name).join(', ')}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className={cn(
                          "w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-all",
                          isSelected 
                            ? "bg-amber-800 border-amber-800 text-white shadow-2xs" 
                            : "border-gray-300 bg-white text-transparent hover:border-gray-400"
                        )}>
                          <Check size={14} strokeWidth={3} className={isSelected ? "opacity-100" : "opacity-0"} />
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between shrink-0">
                <span className="text-xs text-gray-500">
                  {isCurrentGroupRestricted 
                    ? `${(currentDishPickerGroup.allowedProductIds || []).length} prato(s) liberados para os clientes`
                    : 'Todos os pratos ativos estarão disponíveis para escolha'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDishPickerGroupId(null);
                    toast.success('Seleção de pratos salva com sucesso!');
                  }}
                  className="px-5 py-2.5 bg-amber-800 hover:bg-amber-900 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
                >
                  Concluir Seleção
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
