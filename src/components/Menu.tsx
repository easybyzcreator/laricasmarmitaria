import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../firebase';
import { collection, onSnapshot, addDoc, serverTimestamp, doc, updateDoc, query, orderBy } from 'firebase/firestore';
import { Product, Order, Settings, Category, CartItem, Side, ProductSize, ImageGallery, WeightComboGroup, WeightComboTier } from '../types';
import { Plus, Minus, ShoppingBag, X, MessageCircle, MessageSquare, Check, Calendar, Building2, User, Phone, MapPin, RefreshCw, ChevronDown, Snowflake, Flame, Utensils, Apple, Sparkles, Info, AlertCircle, CheckCircle2, Clock, Ban, HelpCircle, Leaf, Search, Package, Scale, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, cleanFirestoreData } from '../lib/utils';
import { toast } from 'sonner';
import BRDatePicker from './BRDatePicker';
import { initialProducts, initialCategories } from '../data/defaultCatalog';
import { initialWeightCombos } from '../data/defaultWeightCombos';

const translations = {
  pt: {
    cartTitle: 'Seu Carrinho',
    emptyCart: 'Seu carrinho está vazio',
    total: 'Total',
    next: 'Próximo: Seus Dados',
    back: 'Voltar',
    finish: 'Finalizar Pedido',
    fullName: 'Nome Completo',
    phone: 'Telefone',
    email: 'E-mail',
    birthday: 'Aniversário (Dia/Mês)',
    birthdayPlaceholder: 'DD/MM',
    street: 'Rua/Avenida',
    number: 'Nº/Apto',
    zipCode: 'CEP',
    city: 'Cidade',
    state: 'Estado',
    observation: 'Observação',
    orderDetails: 'Detalhes do seu Pedido',
    customCakeTitle: 'Opções de Personalização',
    chooseModel: 'Escolha o Modelo',
    chooseSize: 'Escolha o Tamanho',
    chooseDough: 'Escolha a Massa',
    chooseFillings: 'Escolha os Recheios',
    chooseFrosting: 'Escolha a Cobertura',
    chooseSides: 'Escolha os Acompanhamentos',
    excludeIngredients: 'Excluir Ingredientes',
    limitReached: 'Limite atingido',
    addToCart: 'Adicionar ao Carrinho',
    whatsappOrder: 'Pedido',
    whatsappData: 'Dados do Cliente',
    whatsappItems: 'Itens do Pedido',
    whatsappTotal: 'Total do Pedido',
    whatsappDate: 'Data',
    whatsappAt: 'às',
    pickupDate: 'Data de Entrega/Retirada',
    pickupDatePlaceholder: 'DD/MM/AAAA',
    consultMessage: 'Existem itens no pedido com valores a consultar. Aguarde a confirmação pelo WhatsApp.'
  },
  en: {
    cartTitle: 'Your Cart',
    emptyCart: 'Your cart is empty',
    total: 'Total',
    next: 'Next: Your Details',
    back: 'Back',
    finish: 'Finish Order',
    fullName: 'Full Name',
    phone: 'Phone',
    email: 'E-mail',
    birthday: 'Birthday (Day/Month)',
    birthdayPlaceholder: 'DD/MM',
    street: 'Street/Avenue',
    number: 'No./Apt',
    zipCode: 'Zip Code',
    city: 'City',
    state: 'State',
    observation: 'Observation',
    orderDetails: 'Order Details',
    customCakeTitle: 'Customize your Order',
    chooseModel: 'Choose Model',
    chooseSize: 'Choose Size',
    chooseDough: 'Choose Dough',
    chooseFillings: 'Choose Fillings',
    chooseFrosting: 'Choose Frosting',
    chooseSides: 'Choose Sides',
    excludeIngredients: 'Exclude Ingredients',
    limitReached: 'Limit reached',
    addToCart: 'Add to Cart',
    whatsappOrder: 'Order',
    whatsappData: 'Customer Data',
    whatsappItems: 'Order Items',
    whatsappTotal: 'Order Total',
    whatsappDate: 'Date',
    whatsappAt: 'at',
    pickupDate: 'Pickup/Delivery Date',
    pickupDatePlaceholder: 'DD/MM/YYYY',
    consultMessage: 'There are items with values to be consulted. Please wait for confirmation via WhatsApp.'
  }
};

const hasFilledNutritionalInfo = (info?: Product['nutritionalInfo'] | null): boolean => {
  if (!info) return false;
  return Boolean(
    info.servingSize?.trim() ||
    info.servingsPerContainer?.trim() ||
    info.calories?.trim() ||
    info.carbohydrates?.trim() ||
    info.carbs?.trim() ||
    info.totalSugars?.trim() ||
    info.addedSugars?.trim() ||
    info.proteins?.trim() ||
    info.totalFat?.trim() ||
    info.saturatedFat?.trim() ||
    info.transFat?.trim() ||
    info.fiber?.trim() ||
    info.sodium?.trim()
  );
};

const formatBRPhone = (value: string): string => {
  let val = value.replace(/\D/g, '');
  
  // Truncate at 11 digits to strictly respect the 11-digit Brazilian mask: (99) 99999-9999
  if (val.length > 11) {
    val = val.slice(0, 11);
  }
  
  if (val.length === 0) return '';
  if (val.length <= 2) {
    return `(${val}`;
  }
  if (val.length <= 6) {
    return `(${val.slice(0, 2)}) ${val.slice(2)}`;
  }
  if (val.length <= 10) {
    return `(${val.slice(0, 2)}) ${val.slice(2, 6)}-${val.slice(6)}`;
  }
  return `(${val.slice(0, 2)}) ${val.slice(2, 7)}-${val.slice(7)}`;
};

const getCleanWhatsAppPhone = (phone: string): string => {
  let clean = phone.replace(/\D/g, '');
  
  // If the numeric result does not start with '55', add '55' in front
  if (clean.length > 0 && !clean.startsWith('55')) {
    clean = '55' + clean;
  }
  
  return clean;
};

export const getContrastText = (hexColor?: string): string => {
  if (!hexColor) return '#ffffff';
  let hex = hexColor.trim();
  if (hex.startsWith('#')) {
    hex = hex.slice(1);
  }
  if (hex.length === 3) {
    hex = hex.split('').map(char => char + char).join('');
  }
  if (hex.length !== 6) return '#ffffff';
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const hsp = Math.sqrt(
    0.299 * (r * r) +
    0.587 * (g * g) +
    0.114 * (b * b)
  );
  return hsp > 155 ? '#000000' : '#ffffff';
};

export const getColorWithLegibility = (hexColor?: string, defaultColor: string = '#865d39'): string => {
  if (!hexColor) return defaultColor;
  let hex = hexColor.trim();
  if (hex.startsWith('#')) {
    hex = hex.slice(1);
  }
  if (hex.length === 3) {
    hex = hex.split('').map(char => char + char).join('');
  }
  if (hex.length !== 6) return defaultColor;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (luminance > 0.6) {
    return defaultColor;
  }
  return `#${hex}`;
};

const translateSettingsToEnglish = (s: Settings): Settings => {
  return {
    ...s,
    language: 'en',
    currency: 'USD',
    brandName: s.brandName || 'Escola de gastronomia e negócios',
    slogan: !s.slogan || s.slogan.includes('Alimentação saudável') || s.slogan.includes('Cursos completos')
      ? 'Complete gastronomy, confectionery, baking, and culinary business courses.'
      : s.slogan,
    introTitle: s.introTitle || 'Escola de gastronomia e negócios',
    introSubtitle: !s.introSubtitle || s.introSubtitle.includes('Alimentação Saudável') || s.introSubtitle.includes('Aprenda Gastronomia')
      ? 'Learn Authentic Gastronomy and Management'
      : s.introSubtitle,
    introDescription: !s.introDescription || s.introDescription.includes('Pratos nutritivos') || s.introDescription.includes('Acesse nossos')
      ? 'Access our professional trainings, signature recipes, consulting, and culinary business mentorship.'
      : s.introDescription,
    introButtonText: !s.introButtonText || s.introButtonText.includes('INICIAR') || s.introButtonText.includes('ACESSAR')
      ? 'ACCESS OUR MENU / COURSES'
      : s.introButtonText,
    introBottomText: !s.introBottomText || s.introBottomText.includes('ARTESANAL') || s.introBottomText.includes('CURSOS DE')
      ? 'GASTRONOMY & BUSINESS COURSES'
      : s.introBottomText,
    selectorTitle: s.selectorTitle || 'Escola de gastronomia e negócios',
    selectorSubtitle: !s.selectorSubtitle || s.selectorSubtitle.includes('Escolha')
      ? 'Choose your experience'
      : s.selectorSubtitle,
    catalog1Title: !s.catalog1Title || s.catalog1Title.includes('Cardápio') || s.catalog1Title.includes('Acarajé')
      ? 'Main Menu'
      : s.catalog1Title,
    catalog1Desc: !s.catalog1Desc || s.catalog1Desc.includes('Nossos pratos')
      ? 'Our fitness dishes and traditional healthy meals.'
      : s.catalog1Desc,
    catalog1Slogan: !s.catalog1Slogan || s.catalog1Slogan.includes('Refeições')
      ? 'Balanced meals made with love'
      : s.catalog1Slogan,
    catalog2Title: !s.catalog2Title || s.catalog2Title.includes('Bebidas')
      ? 'Drinks & Fit Sweets'
      : s.catalog2Title,
    catalog2Desc: !s.catalog2Desc || s.catalog2Desc.includes('Sucos')
      ? 'Natural juices, smoothies and sugar-free desserts.'
      : s.catalog2Desc,
    catalog2Slogan: !s.catalog2Slogan || s.catalog2Slogan.includes('Refrescância')
      ? 'Healthy freshness and sweetness for your day'
      : s.catalog2Slogan,
    catalog3Title: !s.catalog3Title || s.catalog3Title.includes('Low Carb') || s.catalog3Title.includes('Dietas')
      ? 'Low Carb Diets'
      : s.catalog3Title,
    catalog3Desc: !s.catalog3Desc || s.catalog3Desc.includes('Pratos com baixo')
      ? 'Low-carb, high-protein dishes.'
      : s.catalog3Desc,
    catalog3Slogan: !s.catalog3Slogan || s.catalog3Slogan.includes('Mais foco')
      ? 'More focus on your health and energy'
      : s.catalog3Slogan,
    catalog4Title: !s.catalog4Title || s.catalog4Title.includes('Hipertróficas') || s.catalog4Title.includes('Dietas')
      ? 'Hypertrophy Diets'
      : s.catalog4Title,
    catalog4Desc: !s.catalog4Desc || s.catalog4Desc.includes('Refeições com alto')
      ? 'Healthy high-calorie, protein-rich meals for muscle gain.'
      : s.catalog4Desc,
    catalog4Slogan: !s.catalog4Slogan || s.catalog4Slogan.includes('Combustível')
      ? 'High quality fuel for your workout'
      : s.catalog4Slogan,
    checkoutTitle: !s.checkoutTitle || s.checkoutTitle.includes('Ficamos')
      ? 'We are very happy with your order! Please review the details below.'
      : s.checkoutTitle,
    infoBlock1Title: !s.infoBlock1Title || s.infoBlock1Title.includes('CONFIRMAÇÃO')
      ? 'ORDER CONFIRMATION'
      : s.infoBlock1Title,
    infoBlock1Text: !s.infoBlock1Text || s.infoBlock1Text.includes('WhatsApp')
      ? 'After sending your request, we will contact you on WhatsApp to confirm details.'
      : s.infoBlock1Text,
    infoBlock2Title: !s.infoBlock2Title || s.infoBlock2Title.includes('RETIRADA')
      ? 'STORE PICKUP'
      : s.infoBlock2Title,
    infoBlock2Text: !s.infoBlock2Text || s.infoBlock2Text.includes('endereço') || s.infoBlock2Text.includes('retirada')
      ? 'Check our pickup hours and address details on the final confirmation.'
      : s.infoBlock2Text,
    whatsappClosingMessage: !s.whatsappClosingMessage || s.whatsappClosingMessage.includes('Obrigada')
      ? 'Thank you for your order, we will contact you shortly for confirmation!'
      : s.whatsappClosingMessage
  };
};

export default function Menu({ settings: initialSettings }: { settings: Settings }) {
  const settings = {
    ...initialSettings,
    language: 'pt' as 'pt' | 'en',
    currency: (initialSettings?.currency || 'BRL') as 'BRL' | 'USD'
  };
  const t = translations['pt'];
  const currencySymbol = settings.currency === 'USD' ? '$ ' : 'R$ ';

  const renderTitle = (title: string) => {
    if (title && title.toLowerCase() === 'escola de gastronomia e negócios') {
      return (
        <>
          Escola de gastronomia<br />e negócios
        </>
      );
    }
    return title;
  };

  const DEFAULT_CAKE_SIZES = [
    '7" - 15 a 20 Fatias (Aprox. 1.5kg)',
    '9" - 25 a 30 Fatias (Aprox. 2.5kg)',
    '12" - 40 a 50 Fatias (Aprox. 4.0kg)'
  ];

  const DEFAULT_CAKE_DOUGHS = [
    'Massa de Baunilha',
    'Massa de Chocolate 50% Cacau',
    'Massa Red Velvet'
  ];

  const DEFAULT_CAKE_FILLINGS = [
    'Brigadeiro Gourmet (Chocolate Belga)',
    'Beijinho de Coco (Tradicional)',
    'Doce de Leite Tradicional',
    'Creme de Ninho com Frutas Vermelhas'
  ];

  const DEFAULT_CAKE_TOPPINGS = [
    'Chantininho Cremoso (Ninho)',
    'Ganache de Chocolate Belga',
    'Buttercream Clássico'
  ];

  const DEFAULT_CAKE_TOPPERS = [
    'Nenhum',
    'Feliz Aniversário',
    'Parabéns'
  ];

  const cakeSizesList = (settings.cakeSizes && settings.cakeSizes.length > 0) ? settings.cakeSizes : DEFAULT_CAKE_SIZES;
  const cakeDoughsList = (settings.cakeDoughs && settings.cakeDoughs.length > 0) ? settings.cakeDoughs : DEFAULT_CAKE_DOUGHS;
  const cakeFillingsList = (settings.cakeFillings && settings.cakeFillings.length > 0) ? settings.cakeFillings : DEFAULT_CAKE_FILLINGS;
  const cakeToppingsList = (settings.cakeToppings && settings.cakeToppings.length > 0) ? settings.cakeToppings : DEFAULT_CAKE_TOPPINGS;
  const cakeToppersList = (settings.cakeToppers && settings.cakeToppers.length > 0) ? settings.cakeToppers : DEFAULT_CAKE_TOPPERS;

  const [products, setProducts] = useState<Product[]>(() => {
    return [...initialProducts].sort((a, b) => {
      const oA = typeof a.order === 'number' ? a.order : 9999;
      const oB = typeof b.order === 'number' ? b.order : 9999;
      if (oA !== oB) return oA - oB;
      return (a.title || '').localeCompare(b.title || '');
    });
  });
  const [categories, setCategories] = useState<Category[]>(() => {
    return [...initialCategories].sort((a, b) => {
      const oA = typeof a.order === 'number' ? a.order : 9999;
      const oB = typeof b.order === 'number' ? b.order : 9999;
      return oA - oB;
    });
  });
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [sides, setSides] = useState<Side[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [selectedProductForCustom, setSelectedProductForCustom] = useState<Product | null>(null);
  const [isDietsModalOpen, setIsDietsModalOpen] = useState(false);
  const [isStorageModalOpen, setIsStorageModalOpen] = useState(false);
  const [isDetoxModalOpen, setIsDetoxModalOpen] = useState(false);
  const [isCustomDietModalOpen, setIsCustomDietModalOpen] = useState(false);
  const [selectedSize, setSelectedSize] = useState<ProductSize | null>(null);
  const [mealSelections, setMealSelections] = useState<{
    removals: string[];
    sides: Side[];
  }>({
    removals: [],
    sides: []
  });
  const [sideQuantities, setSideQuantities] = useState<Record<string, number>>({});
  const [selectedCakeSize, setSelectedCakeSize] = useState<string>('');
  const [selectedDough, setSelectedDough] = useState<string>('');
  const [selectedFillings, setSelectedFillings] = useState<string[]>([]);
  const [selectedSandwichFillings, setSelectedSandwichFillings] = useState<string[]>([]);
  const [selectedTopping, setSelectedTopping] = useState<string>('');
  const [selectedToppings, setSelectedToppings] = useState<string[]>([]); // dummy if needed, but not used now
  const [selectedTopper, setSelectedTopper] = useState<string>('');
  const [b2bName, setB2bName] = useState(() => {
    try {
      const saved = localStorage.getItem('b2b_profile_save');
      return saved ? JSON.parse(saved).name || '' : '';
    } catch {
      return '';
    }
  });
  const [b2bResponsibleName, setB2bResponsibleName] = useState(() => {
    try {
      const saved = localStorage.getItem('b2b_profile_save');
      return saved ? JSON.parse(saved).manager || '' : '';
    } catch {
      return '';
    }
  });
  const [b2bPhone, setB2bPhone] = useState(() => {
    try {
      const saved = localStorage.getItem('b2b_profile_save');
      return saved ? JSON.parse(saved).phone || '' : '';
    } catch {
      return '';
    }
  });
  const [b2bAddress, setB2bAddress] = useState(() => {
    try {
      const saved = localStorage.getItem('b2b_profile_save');
      return saved ? JSON.parse(saved).address || '' : '';
    } catch {
      return '';
    }
  });
  const [b2bZipCode, setB2bZipCode] = useState(() => {
    try {
      const saved = localStorage.getItem('b2b_profile_save');
      return saved ? JSON.parse(saved).zipCode || '' : '';
    } catch {
      return '';
    }
  });
  const [b2bCity, setB2bCity] = useState(() => {
    try {
      const saved = localStorage.getItem('b2b_profile_save');
      return saved ? JSON.parse(saved).city || '' : '';
    } catch {
      return '';
    }
  });
  const [b2bFrequency, setB2bFrequency] = useState<'one-time' | 'weekly'>('one-time');
  const [isReturningB2b, setIsReturningB2b] = useState(() => {
    try {
      return localStorage.getItem('b2b_profile_save') ? true : false;
    } catch {
      return false;
    }
  });
  const [b2bSearchResults, setB2bSearchResults] = useState<any[]>([]);
  const [showB2bSearchDropdown, setShowB2bSearchDropdown] = useState(false);
  const [b2bProfiles, setB2bProfiles] = useState<any[]>([]);
  const [pqCoquetel, setPqCoquetel] = useState(0);
  const [pqMedio, setPqMedio] = useState(0);
  const [pqPremium, setPqPremium] = useState(0);
  const [b2bDate, setB2bDate] = useState('');
  const [b2bObservation, setB2bObservation] = useState('');
  const [checkoutStep, setCheckoutStep] = useState<'summary' | 'form' | 'channels' | 'b2b_channels'>('summary');
  const [hasRedirected, setHasRedirected] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedProductForDetails, setSelectedProductForDetails] = useState<Product | null>(null);
  const [b2bSuccessUrls, setB2bSuccessUrls] = useState<{ whatsapp: string } | null>(null);
  const [standardSuccessUrls, setStandardSuccessUrls] = useState<{ whatsapp: string } | null>(null);
  const [galleries, setGalleries] = useState<ImageGallery[]>([]);
  const [selectedStyleNumber, setSelectedStyleNumber] = useState<number | null>(null);
   const [customItemQuantity, setCustomItemQuantity] = useState<number>(1);
  const [sandwichFillingQuantities, setSandwichFillingQuantities] = useState<Record<string, number>>({});
  const [selectedComboProduct, setSelectedComboProduct] = useState<Product | null>(null);
  const [comboDishSelections, setComboDishSelections] = useState<Record<string, number>>({});
  const [comboSelections, setComboSelections] = useState<Record<string, { dish: Product; size?: ProductSize; quantity: number }>>({});
  const getComboSelectionsList = (obj: Record<string, { dish: Product; size?: ProductSize; quantity: number }>): { dish: Product; size?: ProductSize; quantity: number }[] => {
    return Object.values(obj) as { dish: Product; size?: ProductSize; quantity: number }[];
  };
  const [selectedDishForNutritionalInfo, setSelectedDishForNutritionalInfo] = useState<Product | null>(null);
  const [comboSearchTerm, setComboSearchTerm] = useState<string>('');

  // Combos por Gramatura (Tabela de pesos 250g, 350g, etc.)
  const [weightComboGroups, setWeightComboGroups] = useState<WeightComboGroup[]>(() => {
    try {
      const saved = localStorage.getItem('cached_combos_gramatura_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error('Error loading cached weight combos:', e);
    }
    return initialWeightCombos;
  });
  const [selectedWeightGroupId, setSelectedWeightGroupId] = useState<string>('');

  useEffect(() => {
    if (isCustomModalOpen || selectedProductForDetails) {
      setCustomItemQuantity(1);
      setSandwichFillingQuantities({});
    }
  }, [isCustomModalOpen, selectedProductForDetails]);

  const [formData, setFormData] = useState({
    nome: '',
    telefone: '',
    endereco: '',
    street: '',
    number: '',
    zipCode: '',
    city: '',
    state: '',
    aniversario: '',
    observacao: '',
    email: '',
    deliveryOption: 'delivery' as 'delivery' | 'pickup',
    scheduledDate: '',
    scheduledTime: ''
  });

  const [activeScreen, setActiveScreen] = useState<'intro' | 'selector' | 'menu'>(() => {
    try {
      sessionStorage.removeItem('laricas_active_screen');
      localStorage.removeItem('laricas_active_screen');
    } catch {}
    return settings.introEnabled !== false ? 'intro' : 'menu';
  });
  const [selectedCatalog, setSelectedCatalog] = useState<'catalog1' | 'catalog2' | 'catalog3' | 'catalog4' | null>('catalog1');

  useEffect(() => {
    if (settings?.introEnabled === false) {
      setActiveScreen('menu');
    }
  }, [settings?.introEnabled]);

  useEffect(() => {
    if (activeScreen === 'selector') {
      setActiveScreen('menu');
    }
  }, [activeScreen]);

  useEffect(() => {
    if (selectedCatalog !== 'catalog1') {
      setSelectedCatalog('catalog1');
    }
  }, [selectedCatalog]);

  useEffect(() => {
    if (selectedProductForDetails) {
      const product = selectedProductForDetails;
      setCustomItemQuantity(1);
      if (product.sizes && product.sizes.length > 0) {
        setSelectedSize(product.sizes[0]);
      } else {
        setSelectedSize(null);
      }

      if (product.isCustomCake) {
        setSelectedCakeSize('');
        setSelectedDough('');
        setSelectedFillings([]);
        setSelectedTopping('');
        setSelectedTopper('');
        setSelectedStyleNumber(null);
      }

      if (product.isCustomSandwich) {
        setSelectedSandwichFillings([]);
      }

      setMealSelections({
        removals: []
      });
      setSideQuantities({});
    }
  }, [selectedProductForDetails]);

  useEffect(() => {
    console.log('Menu: Inicilizando listeners...');
    setLoading(true);
    
    const unsubProducts = onSnapshot(collection(db, 'produtos'), (snapshot) => {
      const fetchedProducts = snapshot.docs.map(doc => {
        const data = doc.data() as Product;
        const matchingInitial = initialProducts.find(ip => ip.title.trim().toLowerCase() === data.title?.trim().toLowerCase() || ip.id === doc.id);
        const image = data.image || matchingInitial?.image || '';
        return { id: doc.id, ...data, image } as Product;
      });
      console.log('Menu: Produtos carregados:', fetchedProducts.length);
      if (fetchedProducts.length > 0) {
        const sorted = fetchedProducts.sort((a, b) => {
          const oA = typeof a.order === 'number' ? a.order : 9999;
          const oB = typeof b.order === 'number' ? b.order : 9999;
          if (oA !== oB) return oA - oB;
          return (a.title || '').localeCompare(b.title || '');
        });
        setProducts(sorted);
      } else {
        const sorted = [...initialProducts].sort((a, b) => {
          const oA = typeof a.order === 'number' ? a.order : 9999;
          const oB = typeof b.order === 'number' ? b.order : 9999;
          if (oA !== oB) return oA - oB;
          return (a.title || '').localeCompare(b.title || '');
        });
        setProducts(sorted);
      }
      setLoading(false);
    }, (error) => {
      console.error('Menu: Erro ao carregar produtos:', error);
      const sorted = [...initialProducts].sort((a, b) => {
        const oA = typeof a.order === 'number' ? a.order : 9999;
        const oB = typeof b.order === 'number' ? b.order : 9999;
        if (oA !== oB) return oA - oB;
        return (a.title || '').localeCompare(b.title || '');
      });
      setProducts(sorted);
      setLoading(false);
    });

    const unsubCategories = onSnapshot(collection(db, 'categorias'), (snapshot) => {
      const fetchedCategories = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category));
      console.log('Menu: Categorias carregadas:', fetchedCategories.length);
      if (fetchedCategories.length > 0) {
        const sorted = fetchedCategories.sort((a, b) => (typeof a.order === 'number' ? a.order : 9999) - (typeof b.order === 'number' ? b.order : 9999));
        setCategories(sorted);
      } else {
        const sorted = [...initialCategories].sort((a, b) => (typeof a.order === 'number' ? a.order : 9999) - (typeof b.order === 'number' ? b.order : 9999));
        setCategories(sorted);
      }
    }, (error) => {
      console.error('Menu: Erro ao carregar categorias:', error);
      const sorted = [...initialCategories].sort((a, b) => (typeof a.order === 'number' ? a.order : 9999) - (typeof b.order === 'number' ? b.order : 9999));
      setCategories(sorted);
    });

    const unsubSides = onSnapshot(collection(db, 'acompanhamentos'), (snapshot) => {
      const fetchedSides = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Side));
      setSides(fetchedSides);
    }, (error) => {
      console.error('Menu: Erro ao carregar acompanhamentos:', error);
    });

    const unsubGalleries = onSnapshot(collection(db, 'galerias'), (snapshot) => {
      setGalleries(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ImageGallery)));
    }, (error) => {
      console.error('Menu: Erro ao carregar galerias:', error);
    });

    const unsubB2bProfiles = onSnapshot(collection(db, 'pedidos'), (snapshot) => {
      const b2bOrders = snapshot.docs
        .map(doc => doc.data())
        .filter((o: any) => o.isB2B || o.isPJ);
      const profilesMap: Record<string, any> = {};
      b2bOrders.forEach((o: any) => {
        const name = o.b2bCompanyName || o.customerName;
        if (name && !profilesMap[name.toLowerCase()]) {
          profilesMap[name.toLowerCase()] = {
            name: name,
            manager: o.b2bManagerName || '',
            phone: o.phone || '',
            address: o.b2bAddress || o.address || ''
          };
        }
      });
      setB2bProfiles(Object.values(profilesMap));
    }, (error) => {
      console.error('Menu: Erro ao carregar pedidos para perfis B2B:', error);
    });

    const unsubWeightCombos = onSnapshot(collection(db, 'combos_gramatura'), (snapshot) => {
      const fetched = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as WeightComboGroup));
      if (fetched.length > 0) {
        const sorted = fetched.sort((a, b) => (typeof a.order === 'number' ? a.order : 9999) - (typeof b.order === 'number' ? b.order : 9999));
        setWeightComboGroups(sorted);
        try {
          localStorage.setItem('cached_combos_gramatura_v1', JSON.stringify(sorted));
        } catch (e) {
          console.error(e);
        }
      } else {
        const cached = localStorage.getItem('cached_combos_gramatura_v1');
        if (cached) {
          try {
            setWeightComboGroups(JSON.parse(cached));
          } catch (e) {
            setWeightComboGroups(initialWeightCombos);
          }
        } else {
          setWeightComboGroups(initialWeightCombos);
        }
      }
    }, (error) => {
      console.warn('Menu: Erro ao carregar combos_gramatura (usando cache):', error);
      const cached = localStorage.getItem('cached_combos_gramatura_v1');
      if (cached) {
        try {
          setWeightComboGroups(JSON.parse(cached));
        } catch (e) {
          setWeightComboGroups(initialWeightCombos);
        }
      }
    });

    return () => {
      unsubProducts();
      unsubCategories();
      unsubSides();
      unsubGalleries();
      unsubB2bProfiles();
      unsubWeightCombos();
    };
  }, []);

  // Load B2B Profiles for Autocomplete
  useEffect(() => {
    if (!db) return;
    try {
      const q = query(collection(db, 'pedidos'));
      const unsub = onSnapshot(q, (snapshot) => {
        const uniqueProfilesMap: Record<string, any> = {};
        snapshot.docs.forEach(docSnap => {
          const d = docSnap.data();
          if (d.isB2B || d.isPJ) {
            const companyName = d.b2bCompanyName || d.customerName || '';
            const key = companyName.toLowerCase().trim();
            if (key && !uniqueProfilesMap[key]) {
              uniqueProfilesMap[key] = {
                name: companyName,
                manager: d.b2bManagerName || '',
                phone: d.phone || '',
                address: d.b2bAddress || d.address || ''
              };
            }
          }
        });
        setB2bProfiles(Object.values(uniqueProfilesMap));
      });
      return () => unsub();
    } catch (e) {
      console.error("Error loading B2B profiles catalog:", e);
    }
  }, []);

  // Check localStorage for saved B2B profile
  useEffect(() => {
    const saved = localStorage.getItem('b2b_profile_save');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.name) setB2bName(parsed.name);
        if (parsed.manager) setB2bResponsibleName(parsed.manager);
        if (parsed.phone) setB2bPhone(parsed.phone);
        if (parsed.address) setB2bAddress(parsed.address);
        setIsReturningB2b(true);
      } catch (e) {}
    }
  }, []);

  const addToCart = (product: Product, customQty: number = 1) => {
    const hasSizesOpt = !!(product.sizes && product.sizes.length > 0);
    const hasExclusionsOpt = !!(product.isMeal && product.ingredients && product.ingredients.split(',').map(i => i.trim()).filter(Boolean).length > 0);
    const hasSidesOpt = !!(product.isMeal && product.allowedSides && product.allowedSides.filter(id => sides.some(s => s.id === id)).length > 0);
    const isCustomCakeOpt = !!product.isCustomCake;
    const isCustomSandwichOpt = !!product.isCustomSandwich;
    
    // If it requires complex customization (exclusions, sides, cake, or sandwich selection)
    const requiresComplexCustomization = hasExclusionsOpt || hasSidesOpt || isCustomCakeOpt || isCustomSandwichOpt;

    // If we have selectedSize from details modal and NO complex customization is needed, add directly!
    if (hasSizesOpt && selectedSize && !requiresComplexCustomization) {
      if (typeof selectedSize.stock === 'number') {
        const existing = cart.find(item => item.productId === product.id && !item.mealOptions && item.selectedSize?.id === selectedSize.id);
        const currentQty = existing ? existing.quantity : 0;
        if (currentQty + customQty > selectedSize.stock) {
          toast.error(`Estoque insuficiente para o tamanho ${selectedSize.name}. Disponível: ${selectedSize.stock} unid.`);
          return;
        }
      }
      setCart(prev => {
        const existing = prev.find(item => item.productId === product.id && !item.mealOptions && item.selectedSize?.id === selectedSize.id);
        if (existing) {
          return prev.map(item => item === existing ? { ...item, quantity: item.quantity + customQty } : item);
        }
        return [...prev, { id: Math.random().toString(36).substr(2, 9), productId: product.id, quantity: customQty, selectedSize: selectedSize }];
      });
      return;
    }

    const requiresCustomization = hasSizesOpt || hasExclusionsOpt || hasSidesOpt || isCustomCakeOpt || isCustomSandwichOpt;

    if (requiresCustomization) {
      setSelectedProductForCustom(product);
      setMealSelections({
        removals: []
      });
      setSideQuantities({});
      
      // Preserve existing selectedSize if valid for this product, otherwise set first option
      if (product.sizes && product.sizes.length > 0) {
        const isAlreadySelectedSizeValid = selectedSize && product.sizes.some(s => s.id === selectedSize.id);
        if (!isAlreadySelectedSizeValid) {
          setSelectedSize(product.sizes[0]);
        }
      } else {
        setSelectedSize(null);
      }
      
      if (product.isCustomCake) {
        setSelectedCakeSize('');
        setSelectedDough('');
        setSelectedFillings([]);
        setSelectedTopping('');
        setSelectedTopper('');
        setSelectedStyleNumber(null);
      }

      if (product.isCustomSandwich) {
        setSelectedSandwichFillings([]);
      }
      setIsCustomModalOpen(true);
      return;
    }

    setCart(prev => {
      const existing = prev.find(item => item.productId === product.id && !item.mealOptions && !item.selectedSize);
      if (existing) {
        return prev.map(item => item === existing ? { ...item, quantity: item.quantity + customQty } : item);
      }
      return [...prev, { id: Math.random().toString(36).substr(2, 9), productId: product.id, quantity: customQty }];
    });
  };

  const quickAddToCart = (product: Product) => {
    if (Boolean(product.trackStock) && typeof product.stock === 'number') {
      const currentQty = cart
        .filter(item => item.productId === product.id && !item.selectedSize)
        .reduce((sum, item) => sum + item.quantity, 0);
      if (currentQty >= product.stock) {
        toast.error(`Estoque insuficiente. Disponível: ${product.stock} unid.`);
        return;
      }
    }
    setCart(prev => {
      const existing = prev.find(item =>
        item.productId === product.id &&
        !item.mealOptions &&
        !item.selectedSize &&
        !item.cakeOptions &&
        !item.sandwichOptions &&
        !item.comboOptions
      );
      if (existing) {
        return prev.map(item => item === existing ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { id: Math.random().toString(36).substr(2, 9), productId: product.id, quantity: 1 }];
    });
  };

  const incrementSizeQty = (product: Product, size: ProductSize) => {
    setCart(prev => {
      const existing = prev.find(item => item.productId === product.id && item.selectedSize?.id === size.id && !item.mealOptions && !item.cakeOptions);
      if (typeof size.stock === 'number') {
        const currentQty = existing ? existing.quantity : 0;
        if (currentQty >= size.stock) {
          toast.error(`Limite de estoque atingido para o tamanho ${size.name} (${size.stock} unid).`);
          return prev;
        }
      }
      if (existing) {
        return prev.map(item => item === existing ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { id: Math.random().toString(36).substr(2, 9), productId: product.id, quantity: 1, selectedSize: size }];
    });
  };

  const decrementSizeQty = (product: Product, size: ProductSize) => {
    setCart(prev => {
      const existing = prev.find(item => item.productId === product.id && item.selectedSize?.id === size.id && !item.mealOptions && !item.cakeOptions);
      if (existing) {
        if (existing.quantity <= 1) {
          return prev.filter(item => item !== existing);
        }
        return prev.map(item => item === existing ? { ...item, quantity: item.quantity - 1 } : item);
      }
      return prev;
    });
  };

  const getMaxSandwichFillings = (sizeName: string): number => {
    const match = sizeName.match(/(\d+)/);
    if (match) {
      return parseInt(match[1], 10);
    }
    return 1;
  };

  const addMealToCart = () => {
    if (!selectedProductForCustom) return;

    if (selectedProductForCustom.isCustomSandwich) {
      const activeFillings = (Object.entries(sandwichFillingQuantities) as [string, number][])
        .filter(([_, qty]) => qty > 0)
        .map(([name, qty]) => ({ name, qty }));

      if (activeFillings.length === 0) {
        toast.error(settings.language === 'en' ? 'Choose at least 1 option!' : 'Escolha pelo menos 1 opção!');
        return;
      }

      setCart(prev => {
        let currentCart = [...prev];

        for (const { name, qty } of activeFillings) {
          const newSandwichOptions = {
            fillings: [name]
          };

          const existing = currentCart.find(item =>
            item.productId === selectedProductForCustom.id &&
            ((!item.selectedSize && !selectedSize) || (item.selectedSize?.id === selectedSize?.id)) &&
            item.sandwichOptions &&
            JSON.stringify(item.sandwichOptions.fillings) === JSON.stringify(newSandwichOptions.fillings)
          );

          if (existing) {
            currentCart = currentCart.map(item =>
              item.id === existing.id ? { ...item, quantity: item.quantity + qty } : item
            );
          } else {
            currentCart.push({
              id: Math.random().toString(36).substr(2, 9),
              productId: selectedProductForCustom.id,
              quantity: qty,
              sandwichOptions: newSandwichOptions,
              selectedSize: selectedSize || undefined
            });
          }
        }

        return currentCart;
      });

      setIsCustomModalOpen(false);
      setSelectedProductForCustom(null);
      setSelectedSize(null);
      return;
    }

    if (selectedProductForCustom.isCustomCake) {
      const maxFillings = settings.cakeFillingsMax || 2;
      if (selectedFillings.length > maxFillings) {
        toast.error(`Choose at most ${maxFillings} fillings!`);
        return;
      }
      
      setCart(prev => {
        const newCakeOptions = {
          size: selectedCakeSize,
          dough: selectedDough,
          fillings: selectedFillings,
          topping: selectedTopping,
          topper: selectedTopper,
          styleNumber: selectedStyleNumber || undefined
        };
        
        const existing = prev.find(item => 
          item.productId === selectedProductForCustom.id && 
          item.cakeOptions &&
          item.cakeOptions.size === newCakeOptions.size &&
          item.cakeOptions.dough === newCakeOptions.dough &&
          item.cakeOptions.topping === newCakeOptions.topping &&
          item.cakeOptions.topper === newCakeOptions.topper &&
          item.cakeOptions.styleNumber === newCakeOptions.styleNumber &&
          JSON.stringify([...(item.cakeOptions.fillings || [])].sort()) === JSON.stringify([...newCakeOptions.fillings].sort())
        );

        if (existing) {
          return prev.map(item => item.id === existing.id ? { ...item, quantity: item.quantity + customItemQuantity } : item);
        }

        return [
          ...prev,
          {
            id: Math.random().toString(36).substr(2, 9),
            productId: selectedProductForCustom.id,
            quantity: customItemQuantity,
            cakeOptions: newCakeOptions
          }
        ];
      });

      setIsCustomModalOpen(false);
      setSelectedProductForCustom(null);
      return;
    }
    
    const selectedSides: Side[] = [];
    Object.entries(sideQuantities).forEach(([id, qty]) => {
      const side = sides.find(s => s.id === id);
      if (side) {
        for (let i = 0; i < (qty as number); i++) {
          selectedSides.push(side);
        }
      }
    });

    const newMealOptions = selectedProductForCustom.isMeal ? {
      removals: mealSelections.removals,
      sides: selectedSides
    } : undefined;

    setCart(prev => {
      const existing = prev.find(item => 
        item.productId === selectedProductForCustom.id && 
        ((!item.selectedSize && !selectedSize) || (item.selectedSize?.id === selectedSize?.id)) &&
        (!newMealOptions || (
          JSON.stringify([...(item.mealOptions?.removals || [])].sort()) === JSON.stringify([...newMealOptions.removals].sort()) &&
          JSON.stringify([...(item.mealOptions?.sides || [])].map(s => s.id).sort()) === JSON.stringify([...newMealOptions.sides].map(s => s.id).sort())
        ))
      );

      if (existing) {
        return prev.map(item => item.id === existing.id ? { ...item, quantity: item.quantity + customItemQuantity } : item);
      }

      return [
        ...prev, 
        { 
          id: Math.random().toString(36).substr(2, 9), 
          productId: selectedProductForCustom.id, 
          quantity: customItemQuantity,
          mealOptions: newMealOptions,
          selectedSize: selectedSize || undefined
        }
      ];
    });

    setIsCustomModalOpen(false);
    setSelectedProductForCustom(null);
    setSelectedSize(null);
  };

  const addDetailedProductToCart = (product: Product) => {
    if (product.isCustomSandwich) {
      const activeFillings = (Object.entries(sandwichFillingQuantities) as [string, number][])
        .filter(([_, qty]) => qty > 0)
        .map(([name, qty]) => ({ name, qty }));

      if (activeFillings.length === 0) {
        toast.error(settings.language === 'en' ? 'Choose at least 1 option!' : 'Escolha pelo menos 1 opção!');
        return;
      }

      setCart(prev => {
        let currentCart = [...prev];

        for (const { name, qty } of activeFillings) {
          const newSandwichOptions = {
            fillings: [name]
          };

          const existing = currentCart.find(item =>
            item.productId === product.id &&
            ((!item.selectedSize && !selectedSize) || (item.selectedSize?.id === selectedSize?.id)) &&
            item.sandwichOptions &&
            JSON.stringify(item.sandwichOptions.fillings) === JSON.stringify(newSandwichOptions.fillings)
          );

          if (existing) {
            currentCart = currentCart.map(item =>
              item.id === existing.id ? { ...item, quantity: item.quantity + qty } : item
            );
          } else {
            currentCart.push({
              id: Math.random().toString(36).substr(2, 9),
              productId: product.id,
              quantity: qty,
              sandwichOptions: newSandwichOptions,
              selectedSize: selectedSize || undefined
            });
          }
        }

        return currentCart;
      });

      setSelectedProductForDetails(null);
      setSelectedSize(null);
      setSelectedSandwichFillings([]);
      toast.success(settings.language === 'en' ? 'Successfully added to request list!' : 'Adicionado com sucesso ao pedido!');
      return;
    }

    if (product.isCustomCake) {
      const maxFillings = settings.cakeFillingsMax || 2;
      if (selectedFillings.length > maxFillings) {
        toast.error(`Choose at most ${maxFillings} fillings!`);
        return;
      }
      
      setCart(prev => {
        const newCakeOptions = {
          size: selectedCakeSize,
          dough: selectedDough,
          fillings: selectedFillings,
          topping: selectedTopping,
          topper: selectedTopper,
          styleNumber: selectedStyleNumber || undefined
        };
        
        const existing = prev.find(item => 
          item.productId === product.id && 
          item.cakeOptions &&
          item.cakeOptions.size === newCakeOptions.size &&
          item.cakeOptions.dough === newCakeOptions.dough &&
          item.cakeOptions.topping === newCakeOptions.topping &&
          item.cakeOptions.topper === newCakeOptions.topper &&
          item.cakeOptions.styleNumber === newCakeOptions.styleNumber &&
          JSON.stringify([...(item.cakeOptions.fillings || [])].sort()) === JSON.stringify([...newCakeOptions.fillings].sort())
        );

        if (existing) {
          return prev.map(item => item.id === existing.id ? { ...item, quantity: item.quantity + customItemQuantity } : item);
        }

        return [
          ...prev,
          {
            id: Math.random().toString(36).substr(2, 9),
            productId: product.id,
            quantity: customItemQuantity,
            cakeOptions: newCakeOptions
          }
        ];
      });

      setSelectedProductForDetails(null);
      toast.success(settings.language === 'en' ? 'Successfully added to request list!' : 'Adicionado com sucesso ao pedido!');
      return;
    }
    
    const selectedSides: Side[] = [];
    Object.entries(sideQuantities).forEach(([id, qty]) => {
      const side = sides.find(s => s.id === id);
      if (side) {
        for (let i = 0; i < (qty as number); i++) {
          selectedSides.push(side);
        }
      }
    });

    const newMealOptions = product.isMeal ? {
      removals: mealSelections.removals,
      sides: selectedSides
    } : undefined;

    setCart(prev => {
      const existing = prev.find(item => 
        item.productId === product.id && 
        ((!item.selectedSize && !selectedSize) || (item.selectedSize?.id === selectedSize?.id)) &&
        (!newMealOptions || (
          JSON.stringify([...(item.mealOptions?.removals || [])].sort()) === JSON.stringify([...newMealOptions.removals].sort()) &&
          JSON.stringify([...(item.mealOptions?.sides || [])].map(s => s.id).sort()) === JSON.stringify([...newMealOptions.sides].map(s => s.id).sort())
        ))
      );

      if (existing) {
        return prev.map(item => item.id === existing.id ? { ...item, quantity: item.quantity + customItemQuantity } : item);
      }

      return [
        ...prev, 
        { 
          id: Math.random().toString(36).substr(2, 9), 
          productId: product.id, 
          quantity: customItemQuantity,
          mealOptions: newMealOptions,
          selectedSize: selectedSize || undefined
        }
      ];
    });

    setSelectedProductForDetails(null);
    setSelectedSize(null);
    toast.success(settings.language === 'en' ? 'Successfully added to request list!' : 'Adicionado com sucesso ao pedido!');
  };

  const getComboItemKey = (dishId: string, size?: ProductSize) => {
    return `${dishId}___${size ? (size.id || size.name) : 'default'}`;
  };

  const updateComboItemQuantity = (dish: Product, size: ProductSize | undefined, delta: number) => {
    if (!selectedComboProduct) return;
    const isWeightCombo = Boolean(selectedComboProduct.weight || selectedComboProduct.id.startsWith('weight-combo-'));
    const targetQty = Number(selectedComboProduct.comboQuantity) || 5;
    const key = getComboItemKey(dish.id, size);
    const currentQty = comboSelections[key]?.quantity || 0;
    const currentTotal = getComboSelectionsList(comboSelections).reduce((acc, item) => acc + item.quantity, 0);

    if (delta > 0) {
      if (isWeightCombo && currentTotal >= targetQty) {
        toast.error(`Você já atingiu o limite de ${targetQty} marmitas deste pacote!`);
        return;
      }
      // Check stock if tracked (only for variable pronta entrega combos, NOT for weight combos or fixed combos)
      const isFixedOrWeight = Boolean(selectedComboProduct?.weight || selectedComboProduct?.id?.startsWith('weight-combo-') || selectedComboProduct?.comboPricingType === 'fixed' || (selectedComboProduct?.priceType !== 'starting' && selectedComboProduct?.comboPricingType !== 'variable'));
      if (!isFixedOrWeight) {
        const stockLimit = size && typeof size.stock === 'number'
          ? size.stock
          : (dish.trackStock && typeof dish.stock === 'number' ? dish.stock : null);

        if (stockLimit !== null && (currentQty + delta) > stockLimit) {
          toast.error(`Estoque de pronta entrega esgotado (restam apenas ${stockLimit} unid).`);
          return;
        }
      }
    }

    setComboSelections(prev => {
      const next = { ...prev };
      const newQty = currentQty + delta;
      if (newQty <= 0) {
        delete next[key];
      } else {
        next[key] = {
          dish,
          size,
          quantity: newQty
        };
      }
      return next;
    });
  };

  const getComboStartingPrice = (combo: Product) => {
    // Se o lojista definiu um preço base / a partir de para o combo, priorizar este valor
    if (combo.price && combo.price > 0) {
      return combo.price;
    }

    const isDishActive = (p: Product) => p.isActive !== false && (p.isActive as any) !== 'false' && (p.isActive as any) !== 0;

    const allowed = combo.comboAllowedProductIds && combo.comboAllowedProductIds.length > 0
      ? products.filter(p => !p.isCombo && isDishActive(p) && combo.comboAllowedProductIds?.includes(p.id))
      : products.filter(p => !p.isCombo && isDishActive(p));

    if (allowed.length === 0) {
      return combo.price > 0 ? combo.price : (combo.oldPrice || 0);
    }

    const minPrices = allowed.map(p => {
      if (p.hasSizes && p.sizes && p.sizes.length > 0) {
        const validSizes = p.sizes.filter(s => s.price > 0);
        if (validSizes.length > 0) {
          return Math.min(...validSizes.map(s => s.price));
        }
      }
      return p.price > 0 ? p.price : (p.oldPrice || 0);
    }).filter(pr => pr > 0);

    const qty = Number(combo.comboQuantity) || 5;
    if (minPrices.length > 0) {
      return Math.min(...minPrices) * qty;
    }
    return combo.price > 0 ? combo.price : (combo.oldPrice || 0);
  };

  const handleAddComboToCart = () => {
    if (!selectedComboProduct) return;
    const isWeightCombo = Boolean(selectedComboProduct.weight || selectedComboProduct.id.startsWith('weight-combo-'));
    const targetQty = Number(selectedComboProduct.comboQuantity) || 5;
    const currentTotal = getComboSelectionsList(comboSelections).reduce((a, b) => a + b.quantity, 0);

    if (isWeightCombo) {
      if (currentTotal !== targetQty) {
        toast.error(`Por favor, selecione exatamente ${targetQty} marmitas para completar este pacote. Você selecionou ${currentTotal}.`);
        return;
      }
    } else {
      if (currentTotal < targetQty) {
        toast.error(`Por favor, selecione no mínimo ${targetQty} marmitas para este combo. Você selecionou ${currentTotal}.`);
        return;
      }
    }

    const comboItems = getComboSelectionsList(comboSelections)
      .filter(item => item.quantity > 0)
      .map(item => {
        const itemPrice = item.size ? item.size.price : ((item.dish.price > 0) ? item.dish.price : (item.dish.oldPrice || 0));
        return {
          productId: item.dish.id,
          productTitle: item.dish.title,
          quantity: item.quantity,
          sizeId: item.size?.id,
          sizeName: item.size?.name,
          sizePrice: itemPrice
        };
      });

    const isFixedPrice = isWeightCombo && (selectedComboProduct.comboPricingType === 'fixed' || (selectedComboProduct.priceType !== 'starting' && selectedComboProduct.comboPricingType !== 'variable'));
    const fixedPriceValue = (selectedComboProduct.price > 0 ? selectedComboProduct.price : (selectedComboProduct.oldPrice || 0));
    const sumOfItems = comboItems.reduce((sum, item) => sum + ((item.sizePrice || 0) * item.quantity), 0);
    const totalCalculatedPrice = isFixedPrice ? fixedPriceValue : (sumOfItems > 0 ? sumOfItems : fixedPriceValue);

    setCart(prev => [
      ...prev,
      {
        id: Math.random().toString(36).substring(2, 9),
        productId: selectedComboProduct.id,
        quantity: 1,
        comboOptions: {
          items: comboItems,
          totalCalculatedPrice: totalCalculatedPrice
        }
      }
    ]);

    setSelectedComboProduct(null);
    setComboSelections({});
    toast.success('Combo adicionado com sucesso ao seu pedido!');
  };

  const removeFromCart = (cartItemId: string) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === cartItemId);
      if (existing && existing.quantity > 1) {
        return prev.map(item => item.id === cartItemId ? { ...item, quantity: item.quantity - 1 } : item);
      }
      return prev.filter(item => item.id !== cartItemId);
    });
  };

  // Virtual products for Weight Combos
  const allProductsIncludingCombos = useMemo(() => {
    const virtualProducts: Product[] = [];
    weightComboGroups.forEach(g => {
      (g.tiers || []).forEach(t => {
        virtualProducts.push({
          id: `weight-combo-${g.id}-${t.id}`,
          title: `Combo ${t.quantity} Marmitas (${g.weight})`,
          description: t.description || `Pacote de ${t.quantity} marmitas fitness (${g.weight}) com preço fechado.`,
          price: t.price,
          oldPrice: t.oldPrice,
          image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80',
          isCombo: true,
          comboQuantity: t.quantity,
          comboPricingType: 'fixed',
          priceType: 'fixed',
          comboAllowedProductIds: g.allowedProductIds && g.allowedProductIds.length > 0 ? g.allowedProductIds : undefined,
          isActive: t.isActive !== false,
          weight: g.weight
        });
      });
    });
    return [...products, ...virtualProducts];
  }, [products, weightComboGroups]);

  const getAnyProductById = (id: string): Product | undefined => {
    return allProductsIncludingCombos.find(p => p.id === id) || products.find(p => p.id === id);
  };

  const handleSelectWeightComboTier = (group: WeightComboGroup, tier: WeightComboTier) => {
    const virtualComboProduct: Product = {
      id: `weight-combo-${group.id}-${tier.id}`,
      title: `Combo ${tier.quantity} Marmitas (${group.weight})`,
      description: tier.description?.trim() ? tier.description.trim() : '',
      price: tier.price,
      oldPrice: tier.oldPrice,
      image: tier.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80',
      isCombo: true,
      comboQuantity: tier.quantity,
      comboPricingType: 'fixed',
      priceType: 'fixed',
      comboAllowedProductIds: group.allowedProductIds && group.allowedProductIds.length > 0 ? group.allowedProductIds : undefined,
      isActive: true,
      weight: group.weight
    };
    setComboSelections({});
    setSelectedComboProduct(virtualComboProduct);
  };

  const cartItemsCount = cart.reduce((total, item) => total + item.quantity, 0);
  const cartTotal = cart.reduce((total, item) => {
    const product = getAnyProductById(item.productId);
    let itemPrice: number;
    if ((product?.isCombo || item.comboOptions) && item.comboOptions?.totalCalculatedPrice) {
      itemPrice = item.comboOptions.totalCalculatedPrice;
    } else {
      const basePrice = item.selectedSize ? item.selectedSize.price : ((product?.price && product.price > 0) ? product.price : (product?.oldPrice || 0));
      itemPrice = basePrice;
      if (item.mealOptions?.sides) {
        itemPrice += item.mealOptions.sides.reduce((sum, s) => sum + s.price, 0);
      }
    }
    return total + itemPrice * item.quantity;
  }, 0);

  const checkMarmitifyLimit = () => {
    return true;
  };

  const validateCartItems = () => {
    return { isValid: true, message: '' };
  };

  const handleFinalizar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (cart.length === 0) {
      toast.error(settings.language === 'en' ? 'Your cart is empty!' : 'Seu carrinho está vazio!');
      return;
    }

    // Validações de campos obrigatórios e formato de e-mail/telefone
    if (!formData.nome.trim()) {
      toast.error('O campo Nome Completo é obrigatório!');
      return;
    }
    if (!formData.telefone.trim()) {
      toast.error('O campo Telefone é obrigatório!');
      return;
    }
    const phoneDigits = formData.telefone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      toast.error('Por favor, insira um telefone válido com DDD!');
      return;
    }
    if (!formData.aniversario.trim()) {
      toast.error('O campo Aniversário é obrigatório!');
      return;
    }
    if (!/^\d{2}\/\d{2}$/.test(formData.aniversario.trim())) {
      toast.error('Por favor, insira o aniversário no formato DD/MM!');
      return;
    }
    if (!formData.email.trim()) {
      toast.error('O campo E-mail é obrigatório!');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email.trim())) {
      toast.error('Por favor, insira um e-mail válido!');
      return;
    }
    if (!formData.street.trim()) {
      toast.error('O campo Rua/Avenida é obrigatório!');
      return;
    }
    if (!formData.city.trim()) {
      toast.error('O campo Cidade é obrigatório!');
      return;
    }
    if (!formData.state.trim()) {
      toast.error('O campo Estado é obrigatório!');
      return;
    }

    const validation = validateCartItems();
    if (!validation.isValid) {
      toast.error(validation.message);
      return;
    }
    
    if (!checkMarmitifyLimit()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const hasConsultItems = cart.some(item => {
        const p = getAnyProductById(item.productId);
        return p?.priceType === 'consult' || p?.isCustomCake === true;
      });
      
      const orderItems = cart.map(item => {
        const product = getAnyProductById(item.productId)!;
        const basePrice = (product?.isCombo && item.comboOptions?.totalCalculatedPrice)
          ? item.comboOptions.totalCalculatedPrice
          : (item.selectedSize ? item.selectedSize.price : ((product?.price && product.price > 0) ? product.price : (product?.oldPrice || 0)));
        let itemPrice = basePrice;
        if (item.mealOptions?.sides) {
          itemPrice += item.mealOptions.sides.reduce((sum, s) => sum + s.price, 0);
        }

        const cleanedMealOptions = item.mealOptions ? {
          removals: item.mealOptions.removals || [],
          sides: (item.mealOptions.sides || []).map(side => ({
            id: side.id,
            name: side.name,
            price: side.price,
            type: side.type || 'side'
          }))
        } : null;

        return {
          title: item.selectedSize ? `${product.title} (${item.selectedSize.name})` : product.title,
          quantity: item.quantity,
          price: itemPrice,
          priceType: product.priceType || 'fixed',
          mealOptions: cleanedMealOptions,
          selectedSize: item.selectedSize || null,
          cakeOptions: item.cakeOptions || null,
          sandwichOptions: item.sandwichOptions || null,
          comboOptions: item.comboOptions || null
        };
      });

      const calculatedTax = 0;
      const finalTotalWithTax = cartTotal;

      const now = new Date();
      const dayStr = String(now.getDate()).padStart(2, '0');
      const monthStr = String(now.getMonth() + 1).padStart(2, '0');
      const yearStr = now.getFullYear();
      const todayFormatted = `${dayStr}/${monthStr}/${yearStr}`;

      const formattedDateOnly = formData.scheduledDate
        ? (formData.scheduledDate.includes('-')
            ? (() => {
                const parts = formData.scheduledDate.split('-');
                if (parts.length === 3) {
                  return `${parts[2]}/${parts[1]}/${parts[0]}`;
                }
                return formData.scheduledDate;
              })()
            : formData.scheduledDate)
        : todayFormatted;

      const formattedPickupDate = `${formattedDateOnly} (${formData.deliveryOption === 'delivery' ? 'DELIVERY' : 'RETIRADA'})`;

      const orderData: Omit<Order, 'id'> = {
        customerName: formData.nome,
        phone: formData.telefone,
        address: `${formData.street}, ${formData.number || 'S/N'} - ${formData.city} / ${formData.state}`,
        street: formData.street,
        number: formData.number || '',
        zipCode: '',
        city: formData.city,
        state: formData.state,
        pickupDate: formattedPickupDate,
        deliveryOption: formData.deliveryOption || 'delivery',
        scheduledDate: formattedDateOnly,
        scheduledTime: formData.scheduledTime || now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        deliveryStatus: 'pending',
        birthday: formData.aniversario || '',
        observation: formData.observacao || '',
        email: formData.email || '',
        items: orderItems,
        total: finalTotalWithTax,
        subtotal: cartTotal,
        taxRate: 0,
        taxAmount: 0,
        createdAt: serverTimestamp(),
        orderLanguage: settings.language || 'pt'
      };

      console.log('Finalizando pedido...', orderData);
      await addDoc(collection(db, 'pedidos'), cleanFirestoreData(orderData));

      // Atualiza estoque para itens com controle de pronta entrega ativo
      try {
        for (const item of cart) {
          const matchedProduct = products.find(p => p.id === item.productId);
          if (matchedProduct) {
            if (matchedProduct.isCombo && item.comboOptions?.items) {
              const isFixedOrWeight = Boolean(matchedProduct.weight || matchedProduct.id?.startsWith('weight-combo-') || matchedProduct.comboPricingType === 'fixed' || (matchedProduct.priceType !== 'starting' && matchedProduct.comboPricingType !== 'variable'));
              // Combos fixos e por gramatura não são pronta entrega e não diminuem estoque dos pratos avulsos
              if (!isFixedOrWeight) {
                for (const sub of item.comboOptions.items) {
                  const subProduct = products.find(p => p.id === sub.productId);
                  if (subProduct) {
                    const subQty = (sub.quantity || 1) * (item.quantity || 1);
                    if (subProduct.hasSizes && subProduct.sizes && (sub.sizeId || sub.sizeName)) {
                      const updatedSizes = subProduct.sizes.map(s => {
                        if ((sub.sizeId && s.id === sub.sizeId) || (sub.sizeName && s.name === sub.sizeName)) {
                          if (typeof s.stock === 'number') {
                            return { ...s, stock: Math.max(0, s.stock - subQty) };
                          }
                        }
                        return s;
                      });
                      const hasAnyStock = updatedSizes.some(s => typeof s.stock === 'number');
                      const totalSizeStock = hasAnyStock 
                        ? updatedSizes.reduce((acc, s) => acc + (typeof s.stock === 'number' ? s.stock : 0), 0)
                        : subProduct.stock;
                      await updateDoc(doc(db, 'produtos', subProduct.id), {
                        sizes: updatedSizes,
                        ...(hasAnyStock ? { stock: totalSizeStock } : {})
                      });
                    } else if (subProduct.trackStock && typeof subProduct.stock === 'number') {
                      const newStock = Math.max(0, subProduct.stock - subQty);
                      await updateDoc(doc(db, 'produtos', subProduct.id), { stock: newStock });
                    }
                  }
                }
              }
            } else if (matchedProduct.hasSizes && matchedProduct.sizes && item.selectedSize) {
              const updatedSizes = matchedProduct.sizes.map(s => {
                if ((s.id && s.id === item.selectedSize?.id) || s.name === item.selectedSize?.name) {
                  if (typeof s.stock === 'number') {
                    return { ...s, stock: Math.max(0, s.stock - (item.quantity || 1)) };
                  }
                }
                return s;
              });
              const hasAnyStock = updatedSizes.some(s => typeof s.stock === 'number');
              const totalSizeStock = hasAnyStock 
                ? updatedSizes.reduce((acc, s) => acc + (typeof s.stock === 'number' ? s.stock : 0), 0)
                : matchedProduct.stock;

              await updateDoc(doc(db, 'produtos', matchedProduct.id), {
                sizes: updatedSizes,
                ...(hasAnyStock ? { stock: totalSizeStock } : {})
              });
            } else if (matchedProduct.trackStock && typeof matchedProduct.stock === 'number') {
              const newStock = Math.max(0, matchedProduct.stock - (item.quantity || 1));
              await updateDoc(doc(db, 'produtos', matchedProduct.id), { stock: newStock });
            }
          }
        }
      } catch (stockErr) {
        console.warn('Erro ao atualizar estoque:', stockErr);
      }
      
      const timeStr = now.toLocaleTimeString(settings.language === 'en' ? 'en-US' : 'pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
      const dateStr = now.toLocaleDateString(settings.language === 'en' ? 'en-US' : 'pt-BR', { timeZone: 'America/Sao_Paulo' });

      let message = `*${t.whatsappOrder} - ${settings.brandName || settings.slug}*\n`;
      message += `*${t.whatsappDate}:* ${dateStr} ${t.whatsappAt} ${timeStr}\n\n`;
      
      message += `*--- ${t.whatsappData} ---*\n`;
      message += `*${t.fullName}:* ${formData.nome}\n`;
      message += `*${t.phone}:* ${formData.telefone}\n`;
      message += `*${t.email}:* ${formData.email}\n`;
      message += `*${t.birthday}:* ${formData.aniversario}\n`;
      message += `*${t.street}:* ${formData.street}\n`;
      message += `*${t.number}:* ${formData.number || '-'}\n`;
      message += `*${t.state}:* ${formData.state}\n`;
      message += `*${t.city}:* ${formData.city}\n`;
      message += `*${t.observation}:* ${formData.observacao || '-'}\n\n`;

      message += `*--- ${t.whatsappItems} ---*\n`;
      orderItems.forEach((item, idx) => {
        const originalItem = cart[idx];
        if (item.priceType === 'consult') {
          message += `• ${item.quantity}x ${item.title} - (Value to Consult)\n`;
        } else {
          message += `• ${item.quantity}x ${item.title} - ${currencySymbol}${(item.price * item.quantity).toFixed(2)}\n`;
        }
        if (item.mealOptions) {
          if (item.mealOptions.removals.length > 0) {
            message += `  (Excluding: ${item.mealOptions.removals.join(', ')})\n`;
          }
          if (item.mealOptions.sides.length > 0) {
            const normalSidesArr = item.mealOptions.sides.filter(s => s.type !== 'swap');
            const swapSidesArr = item.mealOptions.sides.filter(s => s.type === 'swap');
            
            if (normalSidesArr.length > 0) {
              const grouped = normalSidesArr.reduce((acc: Record<string, number>, s) => { acc[s.name] = (acc[s.name] || 0) + 1; return acc; }, {});
              const str = Object.entries(grouped).map(([name, qty]) => `${name}${Number(qty) > 1 ? ` (${qty}x)` : ''}`).join(', ');
              message += `  (Sides: ${str})\n`;
            }
            if (swapSidesArr.length > 0) {
              const grouped = swapSidesArr.reduce((acc: Record<string, number>, s) => { acc[s.name] = (acc[s.name] || 0) + 1; return acc; }, {});
              const str = Object.entries(grouped).map(([name, qty]) => `${name}${Number(qty) > 1 ? ` (${qty}x)` : ''}`).join(', ');
              message += `  (Swaps: ${str})\n`;
            }
          }
        }
        if (originalItem && originalItem.cakeOptions) {
          const opts = originalItem.cakeOptions;
          if (opts.size) message += `  (Size: ${opts.size})\n`;
          if (opts.dough) message += `  (Dough: ${opts.dough})\n`;
          if (opts.fillings && opts.fillings.length > 0) message += `  (Fillings: ${opts.fillings.join(' + ')})\n`;
          if (opts.topping) message += `  (Topping: ${opts.topping})\n`;
          if (opts.topper) message += `  (Topper: ${opts.topper})\n`;
          if (opts.styleNumber) message += `  (Style Reference: Photo No. ${opts.styleNumber})\n`;
        }
        if (originalItem && originalItem.sandwichOptions) {
          const opts = originalItem.sandwichOptions;
          if (opts.fillings && opts.fillings.length > 0) message += `  (${settings.language === 'en' ? 'State' : 'Estado'}: ${opts.fillings.join(' + ')})\n`;
        }
        if (originalItem && originalItem.comboOptions?.items && originalItem.comboOptions.items.length > 0) {
          const comboProd = getAnyProductById(originalItem.productId);
          const isFixed = comboProd?.comboPricingType === 'fixed' || (comboProd?.priceType !== 'starting' && comboProd?.comboPricingType !== 'variable');
          message += `  (Marmitas do Combo:\n`;
          originalItem.comboOptions.items.forEach(sub => {
            const sizeStr = sub.sizeName ? ` [${sub.sizeName}]` : '';
            const priceStr = (!isFixed && sub.sizePrice) ? ` - ${currencySymbol}${(sub.sizePrice * sub.quantity).toFixed(2)}` : '';
            message += `    • ${sub.quantity}x ${sub.productTitle}${sizeStr}${priceStr}\n`;
          });
          if (originalItem.comboOptions.totalCalculatedPrice) {
            message += `    Total do Combo: ${currencySymbol}${originalItem.comboOptions.totalCalculatedPrice.toFixed(2)}${isFixed ? ' (Preço Fixo)' : ''}\n`;
          }
          message += `  )\n`;
        }
      });

      const finalTotalWithTax2 = cartTotal;

      message += `\n*${t.whatsappTotal}:* ${currencySymbol}${finalTotalWithTax2.toFixed(2)}\n`;
      
      if (hasConsultItems) {
        message += `\n⚠️ *${t.consultMessage}*\n`;
      }
      
      message += `\n${settings.whatsappClosingMessage || 'Obrigada pelo pedido, aguarde que entraremos em contato para confirmação!'}`;

      const encodedMessage = encodeURIComponent(message);
      const cleanPhone = getCleanWhatsAppPhone(settings.whatsappNumber || '');
      
      if (!cleanPhone) {
        toast.error(settings.language === 'en' 
          ? 'Error: Representative contact number is not properly configured in the administration panel.' 
          : 'Erro: Número para contato não configurado corretamente no painel administrativo.'
        );
        return;
      }

      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const whatsappUrl = isIOS 
        ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedMessage}`
        : `https://wa.me/${cleanPhone}?text=${encodedMessage}`;

      setStandardSuccessUrls({ whatsapp: whatsappUrl });
      setCheckoutStep('channels');
      setHasRedirected(false);

      try {
        const opened = window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
        if (opened) {
          setHasRedirected(true);
        }
      } catch (e) {
        console.log('Popup direto bloqueado, cliente usará botão:', e);
      }

      toast.success(settings.language === 'en' ? 'Order saved! Send your order via WhatsApp.' : 'Pedido registrado com sucesso! Envie pelo WhatsApp.');
    } catch (error) {
      console.error("Erro ao salvar pedido:", error);
      toast.error(settings.language === 'en' ? 'Error finalizing order. Please try again.' : 'Erro ao finalizar pedido. Por favor, tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompleteStandardOrder = () => {
    setCart([]);
    setIsModalOpen(false);
    setCheckoutStep('summary');
    setStandardSuccessUrls(null);
    setFormData({ 
      nome: '', 
      telefone: '', 
      endereco: '', 
      street: '',
      number: '',
      state: '',
      city: '',
      aniversario: '', 
      observacao: '', 
      email: '' 
    });
  };

  const handleCompleteB2bOrder = () => {
    setCart([]);
    setIsModalOpen(false);
    setCheckoutStep('summary');
    setB2bSuccessUrls(null);
  };

   const handleFinalizarB2b = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (cart.length === 0) {
      toast.error(settings.language === 'en' ? 'Your cart is empty!' : 'Seu carrinho está vazio!');
      return;
    }

    const validation = validateCartItems();
    if (!validation.isValid) {
      toast.error(validation.message);
      return;
    }

    if (!b2bName.trim() || !b2bResponsibleName.trim() || !b2bPhone.trim() || !b2bAddress.trim() || !b2bZipCode.trim() || !b2bCity.trim() || !b2bDate) {
      toast.error('Please fill in all required fields!');
      return;
    }

    const orderItems = cart.map(item => {
      const product = products.find(p => p.id === item.productId)!;
      let titleStr = item.selectedSize ? `${product.title} (${item.selectedSize.name})` : product.title;
      if (item.cakeOptions) {
        const parts = [];
        if (item.cakeOptions.size) parts.push(`Size: ${item.cakeOptions.size}`);
        if (item.cakeOptions.dough) parts.push(`Dough: ${item.cakeOptions.dough}`);
        if (item.cakeOptions.fillings && item.cakeOptions.fillings.length > 0) parts.push(`Fillings: ${item.cakeOptions.fillings.join(' + ')}`);
        if (item.cakeOptions.topping) parts.push(`Topping: ${item.cakeOptions.topping}`);
        if (item.cakeOptions.topper) parts.push(`Topper: ${item.cakeOptions.topper}`);
        if (item.cakeOptions.styleNumber) parts.push(`Estilo nº ${item.cakeOptions.styleNumber}`);
        titleStr += ` [${parts.join(', ')}]`;
      }
      if (item.sandwichOptions) {
        const parts = [];
        if (item.sandwichOptions.fillings && item.sandwichOptions.fillings.length > 0) parts.push(`${settings.language === 'en' ? 'State' : 'Estado'}: ${item.sandwichOptions.fillings.join(' + ')}`);
        titleStr += ` [${parts.join(', ')}]`;
      }
      if (item.comboOptions?.items && item.comboOptions.items.length > 0) {
        const parts = item.comboOptions.items.map(sub => `${sub.quantity}x ${sub.productTitle}`);
        titleStr += ` [Combo: ${parts.join(', ')}]`;
      }
      return {
        title: titleStr,
        quantity: item.quantity,
        price: 0,
        priceType: 'consult'
      };
    });

    const b2bOrderObj = {
      customerName: b2bName,
      phone: b2bPhone,
      address: b2bAddress,
      zipCode: b2bZipCode,
      city: b2bCity,
      pickupDate: b2bDate ? (() => {
        if (b2bDate.includes('-')) {
          const [year, month, day] = b2bDate.split('-');
          return `${day}/${month}/${year}`;
        }
        return b2bDate;
      })() : '',
      birthday: '',
      observation: b2bObservation,
      email: '',
      items: orderItems,
      total: 0,
      createdAt: serverTimestamp(),
      orderLanguage: 'pt',
      isB2B: true,
      isPJ: true,
      b2bManagerName: b2bResponsibleName,
      b2bFrequency: b2bFrequency,
      b2bCompanyName: b2bName,
      b2bAddress: b2bAddress,
      b2bZipCode: b2bZipCode,
      b2bCity: b2bCity
    };

    try {
      console.log('Sending corporate B2B order request...', b2bOrderObj);
      await addDoc(collection(db, 'pedidos'), b2bOrderObj);

      // Atualiza estoque para itens com controle de pronta entrega ativo
      try {
        for (const item of cart) {
          const matchedProduct = products.find(p => p.id === item.productId);
          if (matchedProduct) {
            if (matchedProduct.hasSizes && matchedProduct.sizes && item.selectedSize) {
              const updatedSizes = matchedProduct.sizes.map(s => {
                if ((s.id && s.id === item.selectedSize?.id) || s.name === item.selectedSize?.name) {
                  if (typeof s.stock === 'number') {
                    return { ...s, stock: Math.max(0, s.stock - (item.quantity || 1)) };
                  }
                }
                return s;
              });
              const hasAnyStock = updatedSizes.some(s => typeof s.stock === 'number');
              const totalSizeStock = hasAnyStock 
                ? updatedSizes.reduce((acc, s) => acc + (typeof s.stock === 'number' ? s.stock : 0), 0)
                : matchedProduct.stock;

              await updateDoc(doc(db, 'produtos', matchedProduct.id), {
                sizes: updatedSizes,
                ...(hasAnyStock ? { stock: totalSizeStock } : {})
              });
            } else if (matchedProduct.trackStock && typeof matchedProduct.stock === 'number') {
              const newStock = Math.max(0, matchedProduct.stock - (item.quantity || 1));
              await updateDoc(doc(db, 'produtos', matchedProduct.id), { stock: newStock });
            }
          }
        }
      } catch (stockErr) {
        console.warn('Erro ao atualizar estoque B2B:', stockErr);
      }
      
      // Persist client details in localStorage so it autofills on subsequent visits!
      localStorage.setItem('b2b_profile_save', JSON.stringify({
        name: b2bName,
        manager: b2bResponsibleName,
        phone: b2bPhone,
        address: b2bAddress,
        zipCode: b2bZipCode,
        city: b2bCity
      }));
      setIsReturningB2b(true);

      const now = new Date();
      const timeStr = now.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
      const dateStr = now.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

      let message = `*Pedido Corporativo - ${settings.brandName || settings.slug}*\n`;
      message += `*Date:* ${dateStr} at ${timeStr}\n\n`;
      message += `*--- COMPANY DETAILS ---*\n`;
      message += `*Company Name:* ${b2bName}\n`;
      message += `*Contact Manager:* ${b2bResponsibleName}\n`;
      message += `*Phone:* ${b2bPhone}\n`;
      message += `*Delivery Address:* ${b2bAddress}\n`;
      message += `*Zip Code:* ${b2bZipCode}\n`;
      message += `*City:* ${b2bCity}\n`;
      message += `*Frequency:* ${b2bFrequency === 'weekly' ? 'Weekly Contract (Recurring)' : 'One-Time Order (Spot)'}\n`;
      message += `*Target Start Date:* ${b2bOrderObj.pickupDate}\n`;
      if (b2bObservation) {
        message += `*Notes:* ${b2bObservation}\n`;
      }
      message += `\n*--- ORDERED ITEMS ---*\n`;
      orderItems.forEach(item => {
        message += `• ${item.quantity}x ${item.title}\n`;
      });
      message += `\n${settings.whatsappClosingMessage || 'Obrigada pelo pedido, aguarde que entraremos em contato para confirmação!'}\n`;
      
      const encodedMessage = encodeURIComponent(message);
      const cleanPhone = getCleanWhatsAppPhone(settings.whatsappNumber || '');

      if (!cleanPhone) {
        toast.error('Representative contact number is not fully configured in the Admin panel.');
        return;
      }

      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const whatsappUrl = isIOS 
        ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedMessage}`
        : `https://wa.me/${cleanPhone}?text=${encodedMessage}`;

      // Save URLs and go to success channels page
      setB2bSuccessUrls({ whatsapp: whatsappUrl });
      setCheckoutStep('b2b_channels');
      setHasRedirected(false);
      toast.success('Corporate order saved! Choose how you would like to submit below.');
    } catch (error) {
      console.error('Error saving B2B corporate order details:', error);
      toast.error('Failed to submit corporate request. Please verify and try again.');
    }
  };

  if (activeScreen === 'intro') {
    return (
      <div className="flex-grow flex flex-col items-center justify-center min-h-screen p-4 select-none">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="glass max-w-sm w-full rounded-3xl p-6 sm:p-8 border border-white/20 shadow-2xl flex flex-col items-center text-center space-y-6 sm:space-y-8"
        >
          {/* Logo Frame */}
          <div className="relative mt-2">
            <div 
              className="w-[160px] h-[160px] rounded-full p-1 bg-white shadow-md flex items-center justify-center overflow-hidden border-2"
              style={{ borderColor: settings.primaryColor }}
            >
              {settings.logo ? (
                <img 
                  src={settings.logo} 
                  alt="Logo" 
                  className="w-full h-full object-cover rounded-full"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="text-4xl">🍽️</span>
              )}
            </div>
          </div>

          {/* Texts Section */}
          <div className="space-y-3">
            <h1 className="text-3xl font-serif text-black font-extrabold italic tracking-tight">
              {renderTitle(settings.introTitle || 'PranaYummy')}
            </h1>
            
            <div className="flex items-center justify-center gap-3 py-1">
              <div className="h-[1px] w-12 bg-black/15" />
              <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: settings.primaryColor }} />
              <div className="h-[1px] w-12 bg-black/15" />
            </div>

            <p className="text-lg font-serif italic text-black/80 font-medium">
              {settings.introSubtitle || 'Comer bem é o primeiro passo para uma vida saudável.'}
            </p>
            
            <p 
              className="text-sm font-medium italic max-w-xs mx-auto"
              style={{ color: settings.primaryColor || '#865d39' }}
            >
              {settings.introDescription || 'Se você quer mais leveza, mais saúde e mais qualidade de vida... comece pelo básico bem feito: sua alimentação.'}
            </p>
          </div>

          {/* CTA Button */}
          <div className="w-full pt-2 space-y-3">
            <button
              onClick={() => {
                setActiveScreen('menu');
              }}
              className="w-full py-4 px-6 rounded-full font-bold text-sm tracking-widest uppercase shadow-xl hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
              style={{ backgroundColor: settings.primaryColor, color: getContrastText(settings.primaryColor) }}
            >
              {settings.introButtonText || 'ACESSAR NOSSO CARDÁPIO'}
            </button>
            
            <p className="text-[10px] font-mono font-bold tracking-widest opacity-60 uppercase text-black pt-1">
              {settings.introBottomText || 'ALIMENTO • CORPO • ALMA'}
            </p>
          </div>
        </motion.div>
      </div>
    );
  }

  if (activeScreen === 'selector') {
    return null;
  }

  if (loading && activeScreen === 'menu') {
    return (
      <div className="flex-grow flex flex-col items-center justify-center min-h-[50vh] p-4 text-center select-none">
        <div 
          className="w-12 h-12 border-4 border-t-transparent rounded-full animate-spin" 
          style={{ borderColor: settings.primaryColor }}
        />
        <p className="mt-4 font-sans font-semibold text-sm text-black/60">
          {settings.language === 'en' ? 'Loading catalog...' : 'Carregando catálogo...'}
        </p>
      </div>
    );
  }

  const filteredCategories = categories.filter(category => {
    const cat = category.catalog || 'catalog1';
    
    // If a category belongs specifically to b2b/corporate, hide it from normal catalogs
    if (cat === 'catalog_b2b' || cat === 'b2b') {
      return false;
    }
    
    if (selectedCatalog) {
      return cat === 'both' || cat === 'all' || cat === selectedCatalog;
    }
    
    return true;
  }).sort((a, b) => (typeof a.order === 'number' ? a.order : 9999) - (typeof b.order === 'number' ? b.order : 9999));

  return (
    <div className="flex-grow flex flex-col items-center p-4 pb-32">
      {/* Removed catalog selector back button */}

        <div className="mt-8 mb-4 relative">
        <div className="w-40 h-40 rounded-full bg-white p-1 shadow-2xl overflow-hidden flex items-center justify-center border-4 border-white">
          <img 
            src={
              selectedCatalog === 'catalog1'
                ? (settings.catalog1Image || 'https://i.ibb.co/X0vYy7L/cakes.png')
                : selectedCatalog === 'catalog2'
                  ? (settings.catalog2Image || 'https://i.ibb.co/68XwD57/meals.png')
                  : selectedCatalog === 'catalog3'
                    ? (settings.catalog3Image || settings.logo || 'https://i.ibb.co/X0vYy7L/cakes.png')
                    : selectedCatalog === 'catalog4'
                      ? (settings.catalog4Image || settings.logo || 'https://i.ibb.co/X0vYy7L/cakes.png')
                      : (settings.logo || 'https://i.ibb.co/1t0DZbPG/patitour-2026-06-05-T085539-099.png')
            } 
            alt="Logo" 
            className="w-full h-full object-cover rounded-full"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>

      <h1 className="text-3xl font-serif font-extrabold italic mb-10 text-center tracking-tight" style={{ color: settings.primaryColor }}>
        {renderTitle(settings.introTitle || settings.brandName || 'Escola de gastronomia e negócios')}
      </h1>

      {(() => {
        const text = selectedCatalog === 'catalog1'
          ? (settings.catalog1Slogan || settings.catalog1Desc || settings.slogan || '')
          : selectedCatalog === 'catalog2'
            ? (settings.catalog2Slogan || settings.catalog2Desc || settings.slogan || '')
            : selectedCatalog === 'catalog3'
              ? (settings.catalog3Slogan || settings.catalog3Desc || settings.slogan || '')
              : selectedCatalog === 'catalog4'
                ? (settings.catalog4Slogan || settings.catalog4Desc || settings.slogan || '')
                : (settings.slogan || 'O sabor que você merece, a um clique de distância.');

        if (selectedCatalog) {
          const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
          if (lines.length > 0) {
            return (
              <div className="flex flex-col items-center mb-12 max-w-sm mx-auto bg-white/40 backdrop-blur-md p-5 rounded-[2rem] border border-white/20 shadow-md">
                <ul className="text-left space-y-2.5 text-xs text-black/80 font-sans font-semibold">
                  {lines.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="shrink-0 select-none mt-0.5" style={{ color: settings.primaryColor || '#865d39' }}>✦</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          }
        }

        return (
          <p className="font-medium mb-12 text-center whitespace-pre-wrap max-w-md mx-auto" style={{ color: settings.textColor || '#3f2b1b' }}>
            {text}
          </p>
        );
      })()}

      <div className="w-full max-w-2xl space-y-12">
        {/* ============================================================ */}
        {/* CAMPO SEPARADO: PACOTES DE MARMITAS POR GRAMATURA */}
        {/* ============================================================ */}
        {(() => {
          const shouldShowWeightCombos = !selectedCatalog || selectedCatalog === 'catalog1' || selectedCatalog === 'both' || selectedCatalog === 'all';
          if (!shouldShowWeightCombos) return null;

          const activeWeightGroups = weightComboGroups.filter(g => g.isActive !== false);
          if (activeWeightGroups.length === 0) return null;

          const currentGroupId = selectedWeightGroupId || (activeWeightGroups[0]?.id || '');
          const currentGroup = activeWeightGroups.find(g => g.id === currentGroupId) || activeWeightGroups[0];
          if (!currentGroup) return null;

          const activeTiers = (currentGroup.tiers || []).filter(t => t.isActive !== false);

          return (
            <div id="secao-combos-gramatura" className="p-5 sm:p-7 rounded-[2.5rem] bg-gradient-to-br from-[#fbf8f3] via-amber-50/60 to-orange-50/40 border-2 border-amber-300/80 shadow-md relative overflow-hidden">
              {/* Top Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 border-b border-amber-900/10 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-950 to-amber-800 text-white flex items-center justify-center shadow-md shrink-0">
                    <Scale size={24} className="text-amber-300" />
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-600/30 text-amber-950 text-[10px] font-black uppercase tracking-wider mb-0.5">
                      <Sparkles size={11} className="text-amber-700" />
                      <span>Pacotes Fechados • Mais Econômico</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-serif font-black tracking-tight text-amber-950">
                      Monte seu Combo por Gramatura
                    </h2>
                  </div>
                </div>

                <p className="text-xs text-amber-900/80 font-medium max-w-xs leading-snug sm:text-right">
                  Escolha o tamanho da porção e monte seu pacote com pratos saudáveis e preço fechado por unidade.
                </p>
              </div>

              {/* Seletor de Abas de Gramatura (ex: 250g, 350g, etc.) */}
              {activeWeightGroups.length > 1 && (
                <div className="mb-5">
                  <label className="text-[11px] font-black uppercase tracking-wider text-amber-950/80 block mb-2">
                    Selecione o tamanho da porção:
                  </label>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {activeWeightGroups.map((g) => {
                      const isSelected = g.id === currentGroup.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setSelectedWeightGroupId(g.id)}
                          className={cn(
                            "px-4 py-2.5 rounded-2xl text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-2 border",
                            isSelected
                              ? "bg-amber-950 text-white border-amber-950 shadow-md scale-[1.02]"
                              : "bg-white/90 text-amber-950 hover:bg-white border-amber-900/15 hover:border-amber-900/30"
                          )}
                        >
                          <span className="font-extrabold">{g.weight}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Descrição do Peso Selecionado */}
              {currentGroup.description && (
                <div className="mb-4 px-4 py-2.5 rounded-xl bg-white/70 border border-amber-900/10 text-xs text-amber-950 font-medium">
                  <strong>{currentGroup.weight}:</strong> {currentGroup.description}
                </div>
              )}

              {/* Cards de Pacotes da Gramatura */}
              {activeTiers.length === 0 ? (
                <div className="p-6 text-center text-xs text-amber-900/70 bg-white/60 rounded-2xl border border-dashed border-amber-300">
                  Nenhum pacote ativo para esta gramatura no momento.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                  {activeTiers.map((tier) => {
                    const unitPrice = tier.unitPrice || (tier.quantity > 0 ? (tier.price / tier.quantity) : 0);
                    const formattedPrice = tier.price.toFixed(2).replace('.', ',');
                    const formattedUnitPrice = unitPrice.toFixed(2).replace('.', ',');
                    const formattedOldPrice = tier.oldPrice ? tier.oldPrice.toFixed(2).replace('.', ',') : null;

                    return (
                      <div
                        key={tier.id}
                        className="p-4 sm:p-5 rounded-3xl bg-white border border-amber-200/90 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between space-y-4 group hover:border-amber-400 overflow-hidden"
                      >
                        <div className="space-y-3">
                          {tier.image && (
                            <div className="w-full h-36 sm:h-40 -mx-4 -mt-4 sm:-mx-5 sm:-mt-5 mb-2 overflow-hidden bg-amber-50 relative border-b border-amber-100/80">
                              <img
                                src={tier.image}
                                alt={`Combo ${tier.quantity} Marmitas`}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                referrerPolicy="no-referrer"
                              />
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-950 border border-amber-200">
                              {currentGroup.weight}
                            </span>
                            {tier.showUnitPriceBadge !== false && unitPrice > 0 && (
                              <span className="text-[11px] font-black text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/80">
                                {currencySymbol} {formattedUnitPrice} / marmita
                              </span>
                            )}
                          </div>

                          <div>
                            <h3 className="font-serif font-black text-lg sm:text-xl text-gray-900 leading-tight">
                              Combo {tier.quantity} Marmitas
                            </h3>
                            {Boolean(tier.description && tier.description.trim()) && (
                              <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                                {tier.description.trim()}
                              </p>
                            )}
                          </div>

                          <div className="pt-2 flex items-baseline gap-2">
                            <span className="text-2xl sm:text-3xl font-serif font-black text-amber-950">
                              {currencySymbol} {formattedPrice}
                            </span>
                            {formattedOldPrice && (
                              <span className="text-xs font-bold line-through text-gray-400">
                                {currencySymbol} {formattedOldPrice}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSelectWeightComboTier(currentGroup, tier)}
                          className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-amber-950 via-amber-900 to-amber-950 hover:from-black hover:to-amber-950 text-white shadow-md hover:shadow-xl transition-all flex items-center justify-between gap-2 cursor-pointer active:scale-[0.98] group"
                        >
                          <div className="w-8 h-8 rounded-xl bg-amber-800/60 flex items-center justify-center shrink-0">
                            <Utensils size={15} className="text-amber-300" />
                          </div>
                          <div className="flex-1 text-center">
                            <span className="block text-xs font-black uppercase tracking-wider text-white">
                              Selecionar Pratos
                            </span>
                            <span className="block text-[11px] font-bold text-amber-200 tracking-normal">
                              {tier.quantity} unid
                            </span>
                          </div>
                          <ChevronRight size={16} className="text-amber-300 group-hover:translate-x-0.5 transition-transform shrink-0" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {filteredCategories.length > 0 ? (
          filteredCategories.map((category) => {
            const categoryProducts = products
              .filter(p => p.categoryId === category.id && p.isActive !== false && !p.onlyInCombos)
              .sort((a, b) => {
                const orderA = typeof a.order === 'number' ? a.order : 9999;
                const orderB = typeof b.order === 'number' ? b.order : 9999;
                if (orderA !== orderB) return orderA - orderB;
                return a.title.localeCompare(b.title);
              });
            if (categoryProducts.length === 0) return null;

            return (
              <div key={category.id} className="space-y-6">
                <div className="border-b border-white/20 pb-2">
                  <h2 className="text-2xl sm:text-3xl font-serif font-black tracking-tight" style={{ color: settings.categoryTextColor || settings.primaryColor }}>
                    {category.title}
                  </h2>
                </div>
                <div className="space-y-4">
                  {categoryProducts.map((product) => {
                    const isProntaEntrega = Boolean(
                      category.title?.toLowerCase().includes('pronta entrega') ||
                      (Boolean(product.trackStock) && typeof product.stock === 'number' && product.stock > 0) ||
                      (product.hasSizes && product.sizes && product.sizes.some(s => Boolean(s.trackStock) && typeof s.stock === 'number' && s.stock > 0))
                    );

                    if (product.isCombo) {
                      const isFixed = Boolean(product.weight) && (product.comboPricingType === 'fixed' || (product.priceType !== 'starting' && product.comboPricingType !== 'variable'));
                      const fixedPrice = (product.price > 0 ? product.price : (product.oldPrice || 0));
                      const startingPrice = getComboStartingPrice(product);
                      const hasOldPrice = Boolean(product.oldPrice && product.oldPrice > (isFixed ? fixedPrice : startingPrice));
                      const formattedPrice = (isFixed ? fixedPrice : startingPrice).toFixed(2).replace('.', ',');

                      return (
                        <motion.div
                          key={product.id}
                          initial={{ opacity: 0, y: 20 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true }}
                          onClick={() => {
                            setSelectedComboProduct(product);
                            setComboSelections({});
                            setComboSearchTerm('');
                          }}
                          className="glass rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 cursor-pointer hover:shadow-md transition-all duration-300 w-full"
                        >
                          <div className="flex items-center gap-3.5 sm:gap-4 w-full">
                            <div className="w-20 h-20 sm:w-24 sm:h-24 md:w-28 md:h-28 rounded-xl overflow-hidden flex-shrink-0 bg-white/50 shadow-sm border border-black/5">
                              {product.image ? (
                                <img src={product.image} alt={product.title} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-gray-400">🍽️</div>
                              )}
                            </div>

                            <div className="flex-1 min-w-0 text-black space-y-1.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isProntaEntrega && (
                                  <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 sm:px-2.5 sm:py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-xs whitespace-nowrap">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                                    Pronta entrega
                                  </span>
                                )}
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-950 border border-amber-500/30 whitespace-nowrap">
                                  {product.weight ? `Pacote ${product.comboQuantity || 5} marmitas (${product.weight})` : `Combo (mín. ${product.comboQuantity || 5} marmitas)`}
                                </span>
                              </div>

                              <h3 className="text-base sm:text-lg font-serif font-bold text-black leading-snug">
                                {product.title}
                              </h3>

                              {product.description && (
                                <p className="text-xs text-black/75 leading-relaxed line-clamp-2">
                                  {product.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-black/10 w-full">
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-baseline gap-2 flex-wrap">
                                {hasOldPrice && (
                                  <span className="text-xs line-through text-gray-400 font-bold whitespace-nowrap">
                                    De {currencySymbol} {product.oldPrice!.toFixed(2).replace('.', ',')}
                                  </span>
                                )}
                                <p className="text-base sm:text-lg font-black font-serif whitespace-nowrap" style={{ color: settings.primaryColor }}>
                                  {isFixed ? `${currencySymbol} ${formattedPrice}` : `A partir de ${currencySymbol} ${formattedPrice}`}
                                </p>
                              </div>
                              <span className="text-[11px] sm:text-xs text-gray-600 font-medium block leading-snug">
                                {product.weight
                                  ? `${product.comboQuantity || 5} marmitas (${product.weight}) • valor fixo fechado`
                                  : `Mínimo de ${product.comboQuantity || 5} marmitas • pratos e tamanhos à escolha`}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedComboProduct(product);
                                setComboSelections({});
                                setComboSearchTerm('');
                              }}
                              className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-full shadow-md font-bold text-xs sm:text-sm hover:scale-[1.02] active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1.5 focus:outline-none shrink-0"
                              style={{ backgroundColor: settings.primaryColor, color: getContrastText(settings.primaryColor) }}
                            >
                              <Plus size={15} />
                              <span>Montar Combo</span>
                            </button>
                          </div>
                        </motion.div>
                      );
                    }

                    return (
                    <motion.div
                      key={product.id}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      className="glass rounded-2xl p-3.5 sm:p-4 md:p-5 flex gap-3.5 sm:gap-4 items-start sm:items-center hover:shadow-md transition-all duration-300 w-full cursor-default"
                    >
                      <div className="w-20 h-20 sm:w-24 sm:h-24 md:w-28 md:h-28 rounded-xl overflow-hidden flex-shrink-0 bg-white/50 shadow-sm border border-black/5 self-start sm:self-center">
                        {product.image ? (
                          <img src={product.image} alt={product.title} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-gray-400">🍽️</div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 text-black flex flex-col justify-between self-stretch gap-2">
                        <div className="space-y-1">
                          {isProntaEntrega && (
                            <div>
                              <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 sm:px-2.5 sm:py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-xs whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                                Pronta entrega
                              </span>
                            </div>
                          )}

                          <h3 className="text-sm sm:text-base md:text-lg font-serif font-bold text-black leading-snug">
                            {product.title}
                          </h3>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            {product.hasSizes && product.sizes && product.sizes.some(s => Boolean(s.trackStock) && typeof s.stock === 'number') ? (
                              product.sizes.filter(s => Boolean(s.trackStock) && typeof s.stock === 'number').every(s => (s.stock ?? 0) <= 0) ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap border bg-red-50 text-red-700 border-red-200">
                                  Esgotado
                                </span>
                              ) : null
                            ) : (Boolean(product.trackStock) && typeof product.stock === 'number') ? (
                              <span className={cn(
                                "text-[10px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap border",
                                product.stock <= 0 
                                  ? "bg-red-50 text-red-700 border-red-200" 
                                  : "bg-emerald-50 text-emerald-800 border-emerald-200"
                              )}>
                                {product.stock <= 0 ? 'Esgotado' : `${product.stock} pronta entrega`}
                              </span>
                            ) : null}
                            {product.isCombo && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-950 border border-amber-500/30 whitespace-nowrap">
                                {product.weight ? `Pacote ${product.comboQuantity || 5} marmitas (${product.weight})` : `Combo (mín. ${product.comboQuantity || 5} marmitas)`}
                              </span>
                            )}
                          </div>
                          {product.description && (
                            <p className="text-[11px] sm:text-xs text-black/75 leading-relaxed line-clamp-2">
                              {product.description}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (product.isCombo) {
                                setSelectedComboProduct(product);
                                setComboSelections({});
                                setComboSearchTerm('');
                                return;
                              }
                              setSelectedProductForDetails(product);
                              if (product.sizes && product.sizes.length > 0) {
                                setSelectedSize(product.sizes[0]);
                              } else {
                                setSelectedSize(null);
                              }
                            }}
                            className="text-[11px] uppercase tracking-wider font-extrabold underline block transition-all focus:outline-none cursor-pointer hover:opacity-80 pt-0.5 text-left"
                            style={{ color: settings.primaryColor }}
                          >
                            {product.isCombo
                              ? (product.weight ? `Montar Pacote (${product.comboQuantity || 5} marmitas)` : `Montar Combo (a partir de ${product.comboQuantity || 5} marmitas)`)
                              : (settings.language === 'en' ? 'View Details' : 'Ver Detalhes')}
                          </button>
                        </div>

                        {/* Bottom Row: Price on left, Action Button on right */}
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/5 mt-auto">
                          <div className="flex flex-col items-start">
                            {product.isCombo ? (() => {
                              const isFixed = Boolean(product.weight) && (product.comboPricingType === 'fixed' || (product.priceType !== 'starting' && product.comboPricingType !== 'variable'));
                              const fixedPrice = (product.price > 0 ? product.price : (product.oldPrice || 0));
                              const startingPrice = getComboStartingPrice(product);
                              const hasOldPrice = Boolean(product.oldPrice && product.oldPrice > (isFixed ? fixedPrice : startingPrice));

                              return (
                                <div className="space-y-0.5">
                                  <div className="flex items-baseline gap-1.5 flex-wrap">
                                    {hasOldPrice && (
                                      <span className="text-[10px] sm:text-xs line-through text-gray-400 font-bold">
                                        De {currencySymbol}{product.oldPrice!.toFixed(2)}
                                      </span>
                                    )}
                                    <p className="text-xs sm:text-base font-black font-serif" style={{ color: settings.primaryColor }}>
                                      {isFixed ? `${currencySymbol}${fixedPrice.toFixed(2)}` : `A partir de ${currencySymbol}${startingPrice.toFixed(2)}`}
                                    </p>
                                  </div>
                                  <span className="text-[10px] text-gray-500 font-medium block">
                                    {product.weight ? `${product.comboQuantity || 5} marmitas (${product.weight}) • valor fixo fechado` : `Mínimo de ${product.comboQuantity || 5} marmitas • pratos e tamanhos à escolha`}
                                  </span>
                                </div>
                              );
                            })() : (product.isCustomCake || product.priceType === 'consult') ? (
                              <span className="text-[9px] sm:text-[10px] uppercase font-serif font-black tracking-wider px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-950 border border-amber-500/20">
                                {settings.language === 'en' ? 'On Request' : 'A Consultar'}
                              </span>
                            ) : product.sizes && product.sizes.length > 0 ? (
                              <div className="space-y-1">
                                <p className="text-xs sm:text-base font-bold" style={{ color: settings.primaryColor }}>
                                  A partir de {currencySymbol}{Math.min(...product.sizes.map(s => s.price)).toFixed(2)}
                                </p>
                                <div className="flex flex-wrap gap-1">
                                  {product.sizes.map((s, idx) => {
                                    const hasSizeStock = Boolean(s.trackStock) && typeof s.stock === 'number';
                                    const isOut = hasSizeStock && (s.stock ?? 0) <= 0;
                                    return (
                                      <span 
                                        key={s.id || idx} 
                                        className={cn(
                                          "text-[10px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1",
                                          isOut 
                                            ? "bg-red-50 text-red-700 border-red-200" 
                                            : hasSizeStock 
                                              ? "bg-emerald-50 text-emerald-800 border-emerald-200" 
                                              : "bg-black/5 text-black/80 border-black/5"
                                        )}
                                      >
                                        <span>{s.name}</span>
                                        {hasSizeStock && (
                                          <span className={cn(
                                            "text-[9px] font-black px-1 rounded-full",
                                            isOut ? "bg-red-200 text-red-900" : "bg-emerald-200 text-emerald-950"
                                          )}>
                                            {isOut ? 'Esgotado' : `${s.stock} pronta entrega`}
                                          </span>
                                        )}
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                            ) : ((product.price && product.price > 0) || (product.oldPrice && product.oldPrice > 0)) ? (
                              <div className="flex items-baseline gap-1.5">
                                {Boolean(product.price && product.price > 0 && product.oldPrice && product.oldPrice > 0) && (
                                  <span className="text-[10px] sm:text-xs line-through opacity-40">
                                    {currencySymbol}{product.oldPrice.toFixed(2)}
                                  </span>
                                )}
                                <p className="text-sm sm:text-base font-black font-serif" style={{ color: settings.primaryColor }}>
                                  {currencySymbol}{(product.price && product.price > 0 ? product.price : product.oldPrice).toFixed(2)}
                                </p>
                              </div>
                            ) : (
                              <span className="text-[9px] sm:text-[10px] uppercase font-serif font-black tracking-wider px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-950 border border-amber-500/20">
                                {settings.language === 'en' ? 'On Request' : 'A Consultar'}
                              </span>
                            )}
                          </div>

                          <div className="flex-shrink-0 flex items-center justify-end cart-button-area pl-1 z-10">
                            {(() => {
                              if (product.isCombo) {
                                return (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedComboProduct(product);
                                      setComboSelections({});
                                      setComboSearchTerm('');
                                    }}
                                    className="px-3.5 py-1.5 rounded-full shadow-md font-bold text-xs hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 focus:outline-none"
                                    style={{ backgroundColor: settings.primaryColor, color: getContrastText(settings.primaryColor) }}
                                  >
                                    <Plus size={14} />
                                    <span>Montar Combo</span>
                                  </button>
                                );
                              }

                              const hasSizeStock = product.hasSizes && product.sizes && product.sizes.some(s => Boolean(s.trackStock) && typeof s.stock === 'number');
                              const allSizesOut = hasSizeStock 
                                ? product.sizes!.filter(s => Boolean(s.trackStock) && typeof s.stock === 'number').every(s => (s.stock ?? 0) <= 0)
                                : false;
                              const isProductStockOut = Boolean(product.trackStock) && typeof product.stock === 'number' && product.stock <= 0;

                              if ((isProductStockOut && !hasSizeStock) || allSizesOut) {
                                return (
                                  <span className="px-3 py-1.5 rounded-full text-[11px] font-bold bg-gray-100 text-gray-400 border border-gray-200 select-none">
                                    Esgotado
                                  </span>
                                );
                              }

                              const requiresMandatoryChoice = Boolean((product.sizes && product.sizes.length > 0) || product.isCustomCake || product.isCustomSandwich);
                              const totalQty = cart.filter(item => item.productId === product.id).reduce((sum, item) => sum + item.quantity, 0);

                              if (requiresMandatoryChoice) {
                                if (totalQty > 0) {
                                  return (
                                    <div className="flex items-center gap-1 bg-white/75 backdrop-blur-sm p-1 rounded-full border border-black/10 shadow-md">
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const productCartItems = cart.filter(item => item.productId === product.id);
                                          if (productCartItems.length > 0) {
                                            const lastItem = productCartItems[productCartItems.length - 1];
                                            removeFromCart(lastItem.id);
                                          }
                                        }}
                                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white hover:bg-gray-100 flex items-center justify-center shadow-sm border border-gray-200 cursor-pointer active:scale-95 transition-all text-black focus:outline-none"
                                      >
                                        <Minus size={12} />
                                      </button>
                                      <span className="font-bold text-xs sm:text-sm min-w-[14px] sm:min-w-[20px] text-center text-black">
                                        {totalQty}
                                      </span>
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedProductForDetails(product);
                                          if (product.sizes && product.sizes.length > 0) {
                                            setSelectedSize(product.sizes[0]);
                                          } else {
                                            setSelectedSize(null);
                                          }
                                        }}
                                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shadow-md cursor-pointer active:scale-95 transition-all focus:outline-none"
                                        style={{ backgroundColor: settings.primaryColor, color: getContrastText(settings.primaryColor) }}
                                      >
                                        <Plus size={12} />
                                      </button>
                                    </div>
                                  );
                                } else {
                                  return (
                                    <button 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedProductForDetails(product);
                                        if (product.sizes && product.sizes.length > 0) {
                                          setSelectedSize(product.sizes[0]);
                                        } else {
                                          setSelectedSize(null);
                                        }
                                      }}
                                      className="w-8 h-8 sm:w-10 sm:h-10 rounded-full shadow-lg font-bold hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center justify-center focus:outline-none"
                                      style={{ backgroundColor: settings.primaryColor, color: getContrastText(settings.primaryColor) }}
                                    >
                                      <Plus size={16} />
                                    </button>
                                  );
                                }
                              } else {
                                if (totalQty > 0) {
                                  return (
                                    <div className="flex items-center gap-1 bg-white/75 backdrop-blur-sm p-1 rounded-full border border-black/10 shadow-md">
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const item = cart.find(i => i.productId === product.id);
                                          if (item) removeFromCart(item.id);
                                        }}
                                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white hover:bg-gray-100 flex items-center justify-center shadow-sm border border-gray-200 cursor-pointer active:scale-95 transition-all text-black focus:outline-none"
                                      >
                                        <Minus size={12} />
                                      </button>
                                      <span className="font-bold text-xs sm:text-sm min-w-[14px] sm:min-w-[20px] text-center text-black">
                                        {totalQty}
                                      </span>
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          quickAddToCart(product);
                                        }}
                                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shadow-md cursor-pointer active:scale-95 transition-all focus:outline-none"
                                        style={{ backgroundColor: settings.primaryColor, color: getContrastText(settings.primaryColor) }}
                                      >
                                        <Plus size={12} />
                                      </button>
                                    </div>
                                  );
                                } else {
                                  return (
                                    <button 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        quickAddToCart(product);
                                      }}
                                      className="w-8 h-8 sm:w-10 sm:h-10 rounded-full shadow-lg font-bold hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center justify-center focus:outline-none"
                                      style={{ backgroundColor: settings.primaryColor, color: getContrastText(settings.primaryColor) }}
                                    >
                                      <Plus size={16} />
                                    </button>
                                  );
                                }
                              }
                            })()}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                    );
                  })}
                </div>
              </div>
            );
          })
        ) : (
          <div className="text-center p-12 opacity-60 glass rounded-2xl">
            {settings.language === 'en' ? 'No products found.' : 'Nenhum produto encontrado.'}
          </div>
        )}
      </div>

      {(selectedCatalog === 'catalog1' || selectedCatalog === 'catalog2' || !selectedCatalog) && 
       (settings?.showStorageInstructionsButton !== false || settings?.showDetoxInstructionsButton !== false) && (
        <div className="w-full flex flex-col items-center mt-28 mb-16 gap-16 relative">
          {/* Button 1: COMO ARMAZENAR E COMO AQUECER */}
          {settings?.showStorageInstructionsButton !== false && (
            <div className="flex flex-col items-center relative">
              <div className="absolute -top-7 z-10 flex flex-col items-center animate-bounce" style={{ animationDuration: '3s' }}>
                <div className="bg-[#f09249] text-white w-[34px] h-[34px] rounded-xl text-sm font-black shadow-md relative flex items-center justify-center border border-white/20">
                  ?
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-[#f09249] rotate-45 border-r border-b border-white/20" />
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => setIsStorageModalOpen(true)}
                className="px-8 py-4 rounded-full font-bold text-xs sm:text-sm tracking-wider uppercase text-white hover:opacity-95 active:scale-95 transition-all cursor-pointer shadow-lg border-0 text-center flex items-center justify-center min-h-[44px]"
                style={{ backgroundColor: '#725b81' }}
              >
                {settings.language === 'en' ? 'How to store and reheat' : 'Como armazenar e como aquecer'}
              </motion.button>
            </div>
          )}

          {/* Button 2: INSTRUÇÕES KIT DETOX */}
          {settings?.showDetoxInstructionsButton !== false && (
            <div className="flex flex-col items-center relative">
              <div className="absolute -top-7 z-10 flex flex-col items-center animate-bounce" style={{ animationDuration: '3s', animationDelay: '1.5s' }}>
                <div className="bg-[#f09249] text-white w-[34px] h-[34px] rounded-xl text-sm font-black shadow-md relative flex items-center justify-center border border-white/20">
                  ?
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-[#f09249] rotate-45 border-r border-b border-white/20" />
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => setIsDetoxModalOpen(true)}
                className="px-8 py-4 rounded-full font-bold text-xs sm:text-sm tracking-wider uppercase text-white hover:opacity-95 active:scale-95 transition-all cursor-pointer shadow-lg border-0 text-center flex items-center justify-center min-h-[44px]"
                style={{ backgroundColor: '#4b6757' }}
              >
                {settings.language === 'en' ? 'Detox Kit Instructions' : 'Instruções Kit Detox'}
              </motion.button>
            </div>
          )}

          {/* Button 3: DIETA PERSONALIZADA */}
          <div className="flex flex-col items-center relative">
            <div className="absolute -top-7 z-10 flex flex-col items-center animate-bounce" style={{ animationDuration: '3s', animationDelay: '2.2s' }}>
              <div className="bg-[#f09249] text-white w-[34px] h-[34px] rounded-xl text-sm font-black shadow-md relative flex items-center justify-center border border-white/20">
                ?
                <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-[#f09249] rotate-45 border-r border-b border-white/20" />
              </div>
            </div>

            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => setIsCustomDietModalOpen(true)}
              className="px-8 py-4 rounded-full font-bold text-xs sm:text-sm tracking-wider uppercase hover:opacity-95 active:scale-95 transition-all cursor-pointer shadow-lg border-0 text-center flex items-center justify-center min-h-[44px]"
              style={{ 
                backgroundColor: settings.primaryColor || '#865d39',
                color: getContrastText(settings.primaryColor || '#865d39')
              }}
            >
              Dieta Personalizada
            </motion.button>
          </div>
        </div>
      )}

      <AnimatePresence>
        {isStorageModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsStorageModalOpen(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] z-10"
            >
              {/* Header with Close button */}
              <div className="p-4 border-b border-gray-200/50 flex items-center justify-between bg-gray-50/50">
                <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider font-sans">
                  {settings.language === 'en' ? 'How to store and reheat' : 'Como armazenar e como aquecer'}
                </h3>
                <button 
                  onClick={() => setIsStorageModalOpen(false)} 
                  className="p-2 hover:bg-gray-200/50 active:scale-90 transition-all rounded-full cursor-pointer text-gray-500 hover:text-black flex items-center justify-center min-w-[44px] min-h-[44px]"
                  aria-label={settings.language === 'en' ? 'Close' : 'Fechar'}
                >
                  <X size={24} />
                </button>
              </div>
              
              {/* Image Content */}
              <div className="p-4 overflow-y-auto flex items-center justify-center bg-gray-50">
                <img 
                  src="https://i.ibb.co/1fPNMqJ5/Gemini-Generated-Image-hlv7wfhlv7wfhlv7.jpg" 
                  alt={settings.language === 'en' ? 'How to store and reheat' : 'Como armazenar e como aquecer'} 
                  className="max-w-full max-h-[70vh] object-contain rounded-2xl shadow-md border border-gray-100"
                  referrerPolicy="no-referrer"
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {cartItemsCount > 0 && (
          <motion.div 
            initial={{ y: 100 }}
            animate={{ y: 0 }}
            exit={{ y: 100 }}
            className="fixed bottom-6 left-4 right-4 max-w-2xl mx-auto z-40"
          >
            <button 
              onClick={() => setIsModalOpen(true)}
              className="w-full h-16 rounded-2xl shadow-2xl flex items-center justify-between px-6 font-bold text-lg transition-transform active:scale-95 cursor-pointer"
              style={{ backgroundColor: settings.primaryColor, color: getContrastText(settings.primaryColor) }}
            >
              <div className="flex items-center gap-3 font-serif">
                <ShoppingBag size={24} />
                <span>{settings.language === 'en' ? 'View Order' : 'Ver Pedido'}</span>
              </div>
              <div className="flex items-center gap-2 font-serif text-sm">
                <span className="bg-white/20 px-2.5 py-1 rounded-full">{cartItemsCount} {cartItemsCount === 1 ? 'item' : 'itens'}</span>
                <span>{currencySymbol}{cartTotal.toFixed(2)}</span>
              </div>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setIsModalOpen(false);
                setCheckoutStep('summary');
              }}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-lg bg-[#ece6db] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] force-dark-headings"
            >
              <div className="p-6 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-2xl font-serif font-bold" style={{ color: '#000000' }}>
                  {checkoutStep === 'summary' ? t.cartTitle : t.finish}
                </h2>
                <button 
                  onClick={() => {
                    setIsModalOpen(false);
                    setCheckoutStep('summary');
                  }} 
                  className="p-2 hover:bg-gray-100 rounded-full"
                  style={{ color: '#000000' }}
                >
                  <X size={24} />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto">
                {checkoutStep === 'summary' ? (
                  <div className="space-y-6">
                    <div className="space-y-3">
                      {cart.map((item) => {
                        const product = getAnyProductById(item.productId);
                        if (!product) return null;
                        return (
                          <div key={item.id} className="bg-white/50 p-3.5 rounded-2xl border border-white/30 w-full shadow-sm space-y-2.5">
                            {/* Top row: Image + Full width Title and Badges */}
                            <div className="flex items-start gap-3 w-full">
                              {product.image ? (
                                <img 
                                  src={product.image} 
                                  alt={product.title} 
                                  className="w-14 h-14 rounded-xl object-cover flex-shrink-0 bg-white/60 border border-black/5" 
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <div className="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0 bg-white/60 border border-black/5 text-gray-400 font-bold text-lg">
                                  🍽️
                                </div>
                              )}
                              <div className="flex-1 min-w-0">
                                <h4 className="font-bold text-sm text-black leading-snug break-words">
                                  {product.title}
                                </h4>
                                
                                {item.selectedSize && (
                                  <div className="mt-1">
                                    <span className="inline-block bg-[#ffedd5] text-[#7c2d12] text-[10px] uppercase tracking-wider font-extrabold px-2 py-0.5 rounded-md leading-tight border border-[#fed7aa] max-w-fit break-words">
                                      {item.selectedSize.name}
                                    </span>
                                  </div>
                                )}

                                {item.mealOptions && (
                                  <div className="text-[10px] leading-tight mt-1 text-black/60 break-words">
                                    {item.mealOptions.removals.length > 0 && `Sem: ${item.mealOptions.removals.join(', ')}`}
                                    {item.mealOptions.removals.length > 0 && item.mealOptions.sides.length > 0 && ' • '}
                                    {item.mealOptions.sides.length > 0 && (() => {
                                      const normalSidesArr = item.mealOptions.sides.filter(s => s.type !== 'swap');
                                      const swapSidesArr = item.mealOptions.sides.filter(s => s.type === 'swap');
                                      
                                      const formatter = (arr: any[]) => Object.entries(arr.reduce((acc: Record<string, number>, s) => { 
                                        acc[s.name] = (acc[s.name] || 0) + 1; 
                                        return acc; 
                                      }, {})).map(([name, qty]) => `${name}${Number(qty) > 1 ? ` (${qty}x)` : ''}`).join(', ');

                                      const listParts = [];
                                      if (normalSidesArr.length > 0) {
                                        listParts.push(`Acompanhamentos: ${formatter(normalSidesArr)}`);
                                      }
                                      if (swapSidesArr.length > 0) {
                                        listParts.push(`Trocas: ${formatter(swapSidesArr)}`);
                                      }
                                      return listParts.join(' • ');
                                    })()}
                                  </div>
                                )}

                                {item.cakeOptions && (
                                  <div className="text-[10px] leading-tight mt-1 space-y-0.5 text-black/60 break-words">
                                    {item.cakeOptions.size && (
                                      <div>Tamanho: <span className="font-bold text-black">{item.cakeOptions.size}</span></div>
                                    )}
                                    {item.cakeOptions.dough && (
                                      <div>Massa: <span className="font-bold text-black">{item.cakeOptions.dough}</span></div>
                                    )}
                                    {item.cakeOptions.fillings && item.cakeOptions.fillings.length > 0 && (
                                      <div>Recheio: <span className="font-bold text-black">{item.cakeOptions.fillings.join(' + ')}</span></div>
                                    )}
                                    {item.cakeOptions.topping && (
                                      <div>Cobertura: <span className="font-bold text-black">{item.cakeOptions.topping}</span></div>
                                    )}
                                    {item.cakeOptions.topper && (
                                      <div>Topo: <span className="font-bold text-black">{item.cakeOptions.topper}</span></div>
                                    )}
                                    {item.cakeOptions.styleNumber && (
                                      <div>Referência: <span className="font-bold text-black">Foto nº {item.cakeOptions.styleNumber}</span></div>
                                    )}
                                  </div>
                                )}
                                {item.sandwichOptions && (
                                  <div className="text-[10px] leading-tight mt-1 space-y-0.5 text-black/60 break-words">
                                    {item.sandwichOptions.fillings && item.sandwichOptions.fillings.length > 0 && (
                                      <div>{settings.language === 'en' ? 'State' : 'Estado'}: <span className="font-bold text-black">{item.sandwichOptions.fillings.join(' + ')}</span></div>
                                    )}
                                  </div>
                                )}
                                {item.comboOptions && item.comboOptions.items.length > 0 && (
                                  <div className="text-[10px] leading-tight mt-1.5 p-2 bg-amber-500/10 rounded-xl border border-amber-500/20 text-black/80 break-words space-y-1">
                                    <span className="font-black text-amber-950 uppercase text-[9px] block">
                                      Marmitas do Combo:
                                    </span>
                                    <ul className="space-y-1">
                                      {item.comboOptions.items.map((sub, sIdx) => {
                                        const isFixed = product?.comboPricingType === 'fixed' || (product?.priceType !== 'starting' && product?.comboPricingType !== 'variable');
                                        return (
                                          <li key={sIdx} className="font-medium text-black flex items-center justify-between gap-2">
                                            <span>
                                              • <span className="font-bold">{sub.quantity}x</span> {sub.productTitle}
                                              {sub.sizeName && (
                                                <span className="ml-1 text-[9px] font-bold px-1 py-0.2 rounded bg-white text-amber-900 border border-amber-200">
                                                  {sub.sizeName}
                                                </span>
                                              )}
                                            </span>
                                            {(!isFixed && sub.sizePrice) ? (
                                              <span className="font-bold text-gray-700 whitespace-nowrap text-[10px]">
                                                {currencySymbol}{(sub.sizePrice * sub.quantity).toFixed(2)}
                                              </span>
                                            ) : isFixed ? (
                                              <span className="text-[9px] font-bold text-emerald-700 uppercase">
                                                Incluso
                                              </span>
                                            ) : null}
                                          </li>
                                        );
                                      })}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Bottom row: Price and Stepper controls */}
                            <div className="flex items-center justify-between pt-1.5 border-t border-black/5">
                              <div>
                                {product.isCombo && item.comboOptions?.totalCalculatedPrice ? (
                                  <div className="flex items-baseline gap-1.5">
                                    <p className="text-sm font-bold text-black">
                                      {currencySymbol}{(item.comboOptions.totalCalculatedPrice * item.quantity).toFixed(2)}
                                    </p>
                                  </div>
                                ) : (product.isCustomCake || product.priceType === 'consult') ? (
                                  <span className="text-[10px] uppercase font-serif font-black tracking-wider px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-950 border border-amber-500/20">
                                    {settings.language === 'en' ? 'On Request' : 'A Consultar'}
                                  </span>
                                ) : item.selectedSize ? (
                                  <div className="flex items-baseline gap-1.5">
                                    {Boolean(item.selectedSize.oldPrice && item.selectedSize.oldPrice > 0) && (
                                      <span className="text-[10px] line-through opacity-40">
                                        {currencySymbol}{item.selectedSize.oldPrice.toFixed(2)}
                                      </span>
                                    )}
                                    <p className="text-sm font-bold text-black">
                                      {currencySymbol}{((item.selectedSize.price + (item.mealOptions?.sides.reduce((sum, s) => sum + s.price, 0) || 0)) * item.quantity).toFixed(2)}
                                    </p>
                                  </div>
                                ) : ((product.price && product.price > 0) || (product.oldPrice && product.oldPrice > 0)) ? (
                                  <div className="flex items-baseline gap-1.5">
                                    {Boolean(product.price && product.price > 0 && product.oldPrice && product.oldPrice > 0) && (
                                      <span className="text-[10px] line-through opacity-40">
                                        {currencySymbol}{product.oldPrice.toFixed(2)}
                                      </span>
                                    )}
                                    <p className="text-sm font-bold text-black">
                                      {currencySymbol}{(((product.price && product.price > 0 ? product.price : product.oldPrice) + (item.mealOptions?.sides.reduce((sum, s) => sum + s.price, 0) || 0)) * item.quantity).toFixed(2)}
                                    </p>
                                  </div>
                                ) : (
                                  <span className="text-[10px] uppercase font-serif font-black tracking-wider px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-950 border border-amber-500/20">
                                    {settings.language === 'en' ? 'On Request' : 'A Consultar'}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <button 
                                  type="button"
                                  onClick={() => removeFromCart(item.id)}
                                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center opacity-90 shadow-sm border border-gray-200 active:scale-95 transition-all cursor-pointer select-none"
                                >
                                  <Minus size={14} style={{ color: '#000000' }} />
                                </button>
                                <span className="font-bold text-sm text-black min-w-[18px] text-center">{item.quantity}</span>
                                <button 
                                  type="button"
                                  onClick={() => {
                                    setCart(prev => prev.map(i => i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i));
                                  }}
                                  className="w-8 h-8 rounded-full flex items-center justify-center shadow-sm font-bold active:scale-95 transition-all cursor-pointer select-none"
                                  style={{ backgroundColor: settings.primaryColor, color: getContrastText(settings.primaryColor) }}
                                >
                                  <Plus size={14} />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    
                    <div className="pt-4 border-t border-gray-200 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-lg font-bold" style={{ color: '#000000' }}>{t.total}</span>
                        <span className="text-2xl font-bold" style={{ color: '#000000' }}>
                          {currencySymbol}{cartTotal.toFixed(2)}
                        </span>
                      </div>
                      {cart.some(item => {
                        const p = getAnyProductById(item.productId);
                        return p?.priceType === 'consult' || p?.isCustomCake === true;
                      }) && (
                        <div className="p-3 rounded-xl bg-yellow-50 border border-yellow-100 text-[10px] text-yellow-800 font-medium">
                          {t.consultMessage}
                        </div>
                      )}
                    </div>

                    {(() => {
                      const validation = validateCartItems();
                      if (!validation.isValid) {
                        return (
                          <div className="p-3 mb-2 rounded-xl bg-red-50 border border-red-100 text-[11px] text-red-800 font-bold flex items-start gap-1.5 leading-relaxed text-left">
                            <span>⚠️</span>
                            <span>{validation.message}</span>
                          </div>
                        );
                      }
                      return null;
                    })()}

                    <button 
                      onClick={() => {
                        const validation = validateCartItems();
                        if (!validation.isValid) {
                          toast.error(validation.message);
                          return;
                        }
                        if (checkMarmitifyLimit()) {
                          setCheckoutStep('form');
                        }
                      }}
                      className="w-full py-4 rounded-xl font-bold text-lg shadow-xl transition-transform active:scale-95 cursor-pointer"
                      style={{ backgroundColor: settings.primaryColor, color: getContrastText(settings.primaryColor) }}
                    >
                      {t.next}
                    </button>
                  </div>
                ) : checkoutStep === 'channels' ? (
                  <div className="space-y-6 text-center py-4 font-sans text-black animate-fade-in">
                    <div className="mx-auto w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-1">
                      <Check size={36} />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-xl font-serif font-black uppercase tracking-wide text-black">
                        PEDIDO SALVO!
                      </h3>
                      <p className="text-xs font-semibold text-black/60 max-w-sm mx-auto">
                        Os detalhes do seu pedido foram registrados com sucesso.
                      </p>
                    </div>

                    {!hasRedirected ? (
                      <>
                        <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 text-amber-950 font-medium text-xs font-sans text-left leading-relaxed">
                          Para concluir o seu pedido e receber uma cópia dele, clique no botão abaixo
                        </div>

                        <div className="grid grid-cols-1 gap-3 pt-2">
                          <a
                            href={standardSuccessUrls?.whatsapp || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              setHasRedirected(true);
                            }}
                            className="flex items-center justify-center gap-2 w-full py-4 px-4 bg-green-600 hover:bg-green-700 text-white rounded-xl font-bold font-sans text-sm shadow-md transition-all active:scale-95 cursor-pointer border-0 text-center"
                          >
                            <MessageCircle size={18} />
                            <span>Enviar Pedido por WhatsApp</span>
                          </a>
                        </div>

                        <button 
                          type="button"
                          onClick={() => {
                            setCheckoutStep('form');
                            setStandardSuccessUrls(null);
                          }}
                          className="text-xs font-bold text-gray-500 hover:text-black hover:underline mt-4 uppercase tracking-wider block mx-auto cursor-pointer"
                        >
                          Voltar para os detalhes
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-green-950 font-medium text-xs font-sans text-left leading-relaxed space-y-2">
                          <p className="font-bold text-sm text-green-800">Seu pedido foi direcionado ao WhatsApp!</p>
                          <p>Se o chat abriu corretamente e você já enviou a mensagem, você pode concluir e limpar o seu carrinho de compras agora.</p>
                          <p className="text-amber-700">Se por acaso o número do WhatsApp estiver incorreto ou houver algum outro problema, clique em "Voltar e Ajustar" para tentar novamente sem perder os dados!</p>
                        </div>

                        <div className="grid grid-cols-1 gap-3 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              handleCompleteStandardOrder();
                            }}
                            className="flex items-center justify-center w-full py-4 px-4 bg-green-600 hover:bg-green-700 text-white rounded-xl font-bold font-sans text-sm shadow-md transition-all active:scale-95 cursor-pointer border-0 text-center"
                          >
                            <span>Sim, Limpar Carrinho e Concluir</span>
                          </button>

                          <a
                            href={standardSuccessUrls?.whatsapp || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-center gap-2 w-full py-3 px-4 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold font-sans text-xs shadow-sm transition-all active:scale-95 cursor-pointer border-0 text-center"
                          >
                            <MessageCircle size={15} />
                            <span>Tentar Enviar Novamente</span>
                          </a>

                          <button 
                            type="button"
                            onClick={() => {
                              setHasRedirected(false);
                            }}
                            className="text-xs font-bold text-gray-500 hover:text-black hover:underline mt-2 uppercase tracking-wider block mx-auto cursor-pointer"
                          >
                            Voltar e Ajustar
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : checkoutStep === 'b2b_channels' ? (
                  <div className="space-y-6 text-center py-4 font-sans text-black animate-fade-in">
                    <div className="mx-auto w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-1">
                      <Check size={36} />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-xl font-serif font-black uppercase tracking-wide text-black">
                        PEDIDO SALVO!
                      </h3>
                      <p className="text-xs font-semibold text-black/60 max-w-sm mx-auto">
                        Os detalhes do seu pedido corporativo foram registrados com sucesso.
                      </p>
                    </div>

                    {!hasRedirected ? (
                      <>
                        <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 text-amber-950 font-medium text-xs font-sans text-left leading-relaxed">
                          Para concluir o seu pedido e receber uma cópia dele, clique no botão abaixo
                        </div>

                        <div className="grid grid-cols-1 gap-3 pt-2">
                          <a
                            href={b2bSuccessUrls?.whatsapp || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              setHasRedirected(true);
                            }}
                            className="flex items-center justify-center gap-2 w-full py-4 px-4 bg-green-600 hover:bg-green-700 text-white rounded-xl font-bold font-sans text-sm shadow-md transition-all active:scale-95 cursor-pointer border-0 text-center"
                          >
                            <MessageCircle size={18} />
                            <span>Enviar Pedido por WhatsApp</span>
                          </a>
                        </div>

                        <button 
                          type="button"
                          onClick={() => {
                            setCheckoutStep('form');
                            setB2bSuccessUrls(null);
                          }}
                          className="text-xs font-bold text-gray-500 hover:text-black hover:underline mt-4 uppercase tracking-wider block mx-auto cursor-pointer"
                        >
                          Voltar para os detalhes
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-green-950 font-medium text-xs font-sans text-left leading-relaxed space-y-2">
                          <p className="font-bold text-sm text-green-800">Seu pedido foi direcionado ao WhatsApp!</p>
                          <p>Se o chat abriu corretamente e você já enviou a mensagem, você pode concluir e limpar o seu carrinho corporativo de compras agora.</p>
                          <p className="text-amber-700">Se por acaso o número do WhatsApp estiver incorreto ou houver algum outro problema, clique em "Voltar e Ajustar" para tentar novamente sem perder os dados!</p>
                        </div>

                        <div className="grid grid-cols-1 gap-3 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              handleCompleteB2bOrder();
                            }}
                            className="flex items-center justify-center w-full py-4 px-4 bg-green-600 hover:bg-green-700 text-white rounded-xl font-bold font-sans text-sm shadow-md transition-all active:scale-95 cursor-pointer border-0 text-center"
                          >
                            <span>Sim, Limpar Carrinho e Concluir</span>
                          </button>

                          <a
                            href={b2bSuccessUrls?.whatsapp || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-center gap-2 w-full py-3 px-4 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold font-sans text-xs shadow-sm transition-all active:scale-95 cursor-pointer border-0 text-center"
                          >
                            <MessageCircle size={15} />
                            <span>Tentar Enviar Novamente</span>
                          </a>

                          <button 
                            type="button"
                            onClick={() => {
                              setHasRedirected(false);
                            }}
                            className="text-xs font-bold text-gray-500 hover:text-black hover:underline mt-2 uppercase tracking-wider block mx-auto cursor-pointer"
                          >
                            Voltar e Ajustar
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : false ? (
                  <div className="space-y-6">
                    <div className="text-center space-y-1">
                      <h3 className="text-xl font-serif font-black uppercase tracking-wide" style={{ color: settings.primaryColor }}>
                        Dados do Pedido Corporativo
                      </h3>
                      <p className="text-xs font-semibold text-black/60 font-sans max-w-sm mx-auto">
                        Informe os dados da sua empresa para enviar o pedido.
                      </p>
                    </div>

                    {isReturningB2b && (
                      <div className="p-3.5 rounded-2xl bg-teal-500/10 border border-teal-500/20 text-teal-950 flex flex-col gap-1.5 font-sans">
                        <p className="text-xs font-bold flex items-center gap-1.5 text-teal-800">
                          <span className="flex h-2.5 w-2.5 rounded-full bg-teal-500 animate-pulse" />
                          Conta Corporativa Salva
                        </p>
                        <p className="text-[10px] opacity-90 leading-tight font-medium">
                          Seus dados estão salvos neste dispositivo. Revise-os abaixo ou limpe para novos dados.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            localStorage.removeItem('b2b_profile_save');
                            setB2bName('');
                            setB2bResponsibleName('');
                            setB2bPhone('');
                            setB2bAddress('');
                            setIsReturningB2b(false);
                            toast.success('Fields cleared successfully!');
                          }}
                          className="self-start text-[9px] uppercase tracking-wider font-extrabold text-red-700 hover:underline mt-1 bg-white border border-red-200 px-2 py-1 rounded-lg border-0 cursor-pointer"
                        >
                          Clear Saved Profile
                        </button>
                      </div>
                    )}

                    <form onSubmit={handleFinalizarB2b} className="space-y-4">
                      {/* Company Name */}
                      <div className="space-y-1 relative">
                        <label className="text-xs font-bold uppercase text-black">Company / Authorized Entity Name *</label>
                        <input 
                          required
                          type="text" 
                          className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black font-sans font-semibold"
                          style={{ '--tw-ring-color': settings.primaryColor } as any}
                          value={b2bName}
                          onChange={e => {
                            const val = e.target.value;
                            setB2bName(val);
                            if (val.trim().length > 1) {
                              const matched = b2bProfiles.filter(p => 
                                p.name.toLowerCase().includes(val.toLowerCase())
                              );
                              setB2bSearchResults(matched);
                              setShowB2bSearchDropdown(matched.length > 0);
                            } else {
                              setShowB2bSearchDropdown(false);
                            }
                          }}
                        />
                        {showB2bSearchDropdown && b2bSearchResults.length > 0 && (
                          <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg max-h-40 overflow-y-auto">
                            {b2bSearchResults.map((profile, i) => (
                              <button
                                key={i}
                                type="button"
                                className="w-full text-left px-4 py-2 hover:bg-gray-100 text-xs font-semibold text-gray-800 border-b border-gray-50 last:border-b-0 border-0 cursor-pointer"
                                onClick={() => {
                                  setB2bName(profile.name);
                                  setB2bResponsibleName(profile.manager || '');
                                  setB2bPhone(profile.phone || '');
                                  setB2bAddress(profile.address || '');
                                  setShowB2bSearchDropdown(false);
                                }}
                              >
                                {profile.name} (Responsible: {profile.manager})
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Responsible names */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">Authorized Contact Manager *</label>
                          <input 
                            required
                            type="text" 
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black font-sans font-semibold"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={b2bResponsibleName}
                            onChange={e => setB2bResponsibleName(e.target.value)}
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">Corporate/Business Phone *</label>
                          <input 
                            required
                            type="tel" 
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black font-sans font-semibold"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={b2bPhone}
                            onChange={e => setB2bPhone(formatBRPhone(e.target.value))}
                            placeholder="(99) 99999-9999"
                          />
                        </div>
                      </div>

                      {/* Commercial Address */}
                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase text-black">Company Receiving Address *</label>
                        <input 
                          required
                          type="text" 
                          placeholder="Street, Number, Suite, Postal Code..."
                          className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black font-sans font-semibold"
                          style={{ '--tw-ring-color': settings.primaryColor } as any}
                          value={b2bAddress}
                          onChange={e => setB2bAddress(e.target.value)}
                        />
                      </div>

                      {/* Zip Code and City */}
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">Zip Code *</label>
                          <input 
                            required
                            type="text" 
                            placeholder="Zip Code"
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black font-sans font-semibold"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={b2bZipCode}
                            onChange={e => setB2bZipCode(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">City *</label>
                          <input 
                            required
                            type="text" 
                            placeholder="City"
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black font-sans font-semibold"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={b2bCity}
                            onChange={e => setB2bCity(e.target.value)}
                          />
                        </div>
                      </div>

                      {/* Plan and Date */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold uppercase text-black block">Preferred Order Interval *</label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setB2bFrequency('one-time')}
                              className={cn(
                                "py-2.5 px-3 rounded-xl font-bold font-sans text-xs border text-center transition-all cursor-pointer",
                                b2bFrequency === 'one-time'
                                  ? "bg-black text-white border-black"
                                  : "bg-white text-black border-gray-300 hover:bg-gray-50"
                              )}
                            >
                              One-Time Order (Spot)
                            </button>
                            <button
                              type="button"
                              onClick={() => setB2bFrequency('weekly')}
                              className={cn(
                                "py-2.5 px-3 rounded-xl font-bold font-sans text-xs border text-center transition-all cursor-pointer",
                                b2bFrequency === 'weekly'
                                  ? "bg-black text-white border-black"
                                  : "bg-white text-black border-gray-300 hover:bg-gray-50"
                              )}
                            >
                              Weekly Plan (Recurring)
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">Data de Entrega (DD/MM/AAAA) *</label>
                          <BRDatePicker
                            id="b2b-checkout-date"
                            required
                            outputFormat="iso"
                            placeholder="DD/MM/AAAA"
                            value={b2bDate}
                            onChange={setB2bDate}
                            primaryColor={settings.primaryColor}
                          />
                        </div>
                      </div>

                      {/* Observations */}
                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase text-black">Additional Handling Instructions / Notes</label>
                        <textarea 
                          rows={2}
                          placeholder="EX: Prefer receiving hours, special billing details or building receiving dock specs..."
                          className="w-full p-2.5 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black text-xs font-semibold"
                          style={{ '--tw-ring-color': settings.primaryColor } as any}
                          value={b2bObservation}
                          onChange={e => setB2bObservation(e.target.value)}
                        />
                      </div>

                      <div className="flex gap-3 pt-4">
                        <button 
                          type="button"
                          onClick={() => setCheckoutStep('summary')}
                          className="px-6 py-4 rounded-xl bg-white border border-gray-200 text-black font-bold cursor-pointer font-serif border-0 hover:bg-gray-50 transition-colors"
                        >
                          {t.back}
                        </button>
                        <button 
                          type="submit"
                          className="flex-grow py-4 rounded-xl font-bold text-lg shadow-xl transition-transform active:scale-95 cursor-pointer font-serif border-0"
                          style={{ backgroundColor: settings.primaryColor || '#865d39', color: getContrastText(settings.primaryColor || '#865d39') }}
                        >
                          Enviar Pedido Corporativo
                        </button>
                      </div>
                    </form>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="text-center space-y-1">
                      <h3 className="text-xl font-serif font-bold" style={{ color: '#000000' }}>{t.orderDetails}</h3>
                      {settings.checkoutTitle && (
                        <p className="text-sm font-medium italic leading-relaxed px-4" style={{ color: '#000000' }}>
                          {settings.checkoutTitle}
                        </p>
                      )}
                    </div>

                    {(settings.infoBlock1Title || settings.infoBlock1Text || settings.infoBlock2Title || settings.infoBlock2Text) && (
                      <div className="grid grid-cols-1 gap-3">
                        {settings.infoBlock1Title && (
                          <div className="bg-white/50 p-4 rounded-2xl border border-white/20 shadow-sm">
                            <h4 className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: '#000000' }}>{settings.infoBlock1Title}</h4>
                            <p className="text-[10px] leading-relaxed" style={{ color: '#000000' }}>{settings.infoBlock1Text}</p>
                          </div>
                        )}
                        {settings.infoBlock2Title && (
                          <div className="bg-white/50 p-4 rounded-2xl border border-white/20 shadow-sm">
                            <h4 className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: '#000000' }}>{settings.infoBlock2Title}</h4>
                            <p className="text-[10px] leading-relaxed" style={{ color: '#000000' }}>{settings.infoBlock2Text}</p>
                          </div>
                        )}
                      </div>
                    )}

                    <form onSubmit={handleFinalizar} className="space-y-4">
                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase text-black">{t.fullName}</label>
                        <input 
                          required
                          type="text" 
                          className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                          style={{ '--tw-ring-color': settings.primaryColor } as any}
                          value={formData.nome}
                          onChange={e => setFormData({...formData, nome: e.target.value})}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black flex items-center gap-1">
                            {t.phone} <span className="text-green-600 font-extrabold text-[10px] bg-green-50 px-1.5 py-0.5 rounded border border-green-200">BR (+55)</span>
                          </label>
                          <div className="relative flex items-center">
                            <span className="absolute left-3 text-xs font-extrabold text-green-700 bg-green-50 px-1 rounded pointer-events-none select-none">+55</span>
                            <input 
                              required
                              type="tel" 
                              className="w-full p-3 pl-12 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black font-semibold"
                              style={{ '--tw-ring-color': settings.primaryColor } as any}
                              value={formData.telefone}
                              onChange={e => setFormData({...formData, telefone: formatBRPhone(e.target.value)})}
                              placeholder="(99) 99999-9999"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">
                            {t.birthday}
                          </label>
                          <input 
                            required
                            type="text" 
                            placeholder={t.birthdayPlaceholder}
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={formData.aniversario}
                            onChange={e => {
                              let val = e.target.value.replace(/\D/g, '');
                              if (val.length > 4) val = val.slice(0, 4);
                              if (val.length > 2) {
                                val = val.slice(0, 2) + '/' + val.slice(2);
                              }
                              setFormData({...formData, aniversario: val});
                            }}
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase text-black">{t.email}</label>
                        <input 
                          required
                          type="email" 
                          className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                          style={{ '--tw-ring-color': settings.primaryColor } as any}
                          value={formData.email}
                          onChange={e => setFormData({...formData, email: e.target.value})}
                        />
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-2 space-y-1">
                          <label className="text-xs font-bold uppercase text-black">{t.street}</label>
                          <input 
                            required
                            type="text" 
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={formData.street}
                            onChange={e => setFormData({...formData, street: e.target.value})}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">{t.number}</label>
                          <input 
                            type="text" 
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={formData.number}
                            onChange={e => setFormData({...formData, number: e.target.value})}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">{t.city}</label>
                          <input 
                            required
                            type="text" 
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={formData.city}
                            onChange={e => setFormData({...formData, city: e.target.value})}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">{t.state}</label>
                          <input 
                            required
                            type="text" 
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={formData.state}
                            onChange={e => setFormData({...formData, state: e.target.value})}
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase text-black">{t.observation}</label>
                        <textarea 
                          rows={2}
                          className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                          style={{ '--tw-ring-color': settings.primaryColor } as any}
                          value={formData.observacao}
                          onChange={e => setFormData({...formData, observacao: e.target.value})}
                        />
                      </div>

                      <div className="flex gap-3 pt-4">
                        <button 
                          type="button"
                          onClick={() => setCheckoutStep('summary')}
                          className="px-6 py-4 rounded-xl bg-white border border-gray-200 font-bold"
                          style={{ color: '#000000' }}
                        >
                          {t.back}
                        </button>
                        <button 
                          type="submit"
                          disabled={isSubmitting}
                          className={`flex-grow py-4 rounded-xl font-bold text-lg shadow-xl transition-transform active:scale-95 ${isSubmitting ? 'opacity-50 cursor-not-allowed' : ''}`}
                          style={{ backgroundColor: settings.primaryColor || '#865d39', color: getContrastText(settings.primaryColor || '#865d39') }}
                        >
                          {isSubmitting 
                            ? (settings.language === 'en' ? 'Processing...' : 'Processando...') 
                            : t.finish}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedProductForDetails && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedProductForDetails(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-lg bg-[#ece6db] rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-black font-sans force-dark-headings"
              style={{ '--text-color': '#000000' } as any}
            >
              {/* Close button top right overlay */}
              <button
                onClick={() => setSelectedProductForDetails(null)}
                className="absolute top-4 right-4 z-10 p-2 bg-black/35 hover:bg-black/50 text-white backdrop-blur-sm rounded-full transition-all border-0 focus:outline-none cursor-pointer"
              >
                <X size={18} />
              </button>

              {/* Scrollable Container */}
              <div className="overflow-y-auto w-full flex-grow">
                {/* Hero Product Image */}
                {selectedProductForDetails.image ? (
                  <div className="w-full aspect-[4/3] bg-white flex items-center justify-center overflow-hidden">
                    <img 
                      src={selectedProductForDetails.image} 
                      alt={selectedProductForDetails.title} 
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                ) : (
                  <div className="w-full h-36 bg-amber-100/50 flex items-center justify-center">
                    <Utensils size={40} className="text-amber-900/30" />
                  </div>
                )}

                <div className="p-6 md:p-8 space-y-6">
                  {/* Title & Stats */}
                  <div className="space-y-1">
                    <h2 className="text-2xl md:text-3xl font-serif font-black tracking-tight text-black leading-tight">
                      {selectedProductForDetails.title}
                    </h2>
                    {selectedProductForDetails.categoryTitle && (
                      <span className="inline-block px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-orange-100 text-orange-950 rounded-lg">
                        {selectedProductForDetails.categoryTitle}
                      </span>
                    )}
                  </div>

                  {/* Pricing Display */}
                  <div className="p-4 rounded-2xl bg-white/50 border border-white/20">
                    <label className="text-[10px] font-black uppercase text-black/50 block tracking-wider mb-2">
                      {settings.language === 'en' ? 'Price & Options' : 'Preço e Opções'}
                    </label>

                    {selectedProductForDetails.sizes && selectedProductForDetails.sizes.length > 0 ? (
                      <div className="space-y-2.5">
                        <p className="text-xs font-bold text-black/70">
                          {settings.language === 'en' ? 'Choose your size / option:' : 'Escolha o tamanho da marmita:'}
                        </p>
                        <div className={cn(
                          "grid gap-2.5",
                          selectedProductForDetails.sizes.length >= 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"
                        )}>
                          {selectedProductForDetails.sizes.map((s, idx) => {
                            const isSelected = selectedSize?.id === s.id;
                            return (
                              <button
                                key={s.id || idx}
                                type="button"
                                onClick={() => {
                                  setSelectedSize(s);
                                  if (selectedProductForDetails.isCustomSandwich) {
                                    setSelectedSandwichFillings([]);
                                  }
                                }}
                                className={cn(
                                  "w-full flex items-center justify-between p-3 sm:p-3.5 rounded-2xl font-bold text-xs border-2 text-left transition-all cursor-pointer",
                                  isSelected 
                                    ? "border-black bg-white shadow-md scale-[1.01]" 
                                    : "border-black/10 bg-white/70 hover:border-black/30 hover:bg-white text-black"
                                )}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className={cn(
                                    "w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-all",
                                    isSelected ? "border-black bg-black text-white" : "border-gray-300 bg-white"
                                  )}>
                                    {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                                  </div>
                                  <div className="flex flex-col min-w-0">
                                    <span className="text-sm font-bold text-black leading-snug truncate">{s.name}</span>
                                    <div className="flex items-baseline gap-1.5 mt-0.5">
                                      <span className="text-xs font-extrabold text-black" style={{ color: settings.primaryColor || '#865d39' }}>
                                        {currencySymbol}{s.price.toFixed(2)}
                                      </span>
                                      {Boolean(s.oldPrice && s.oldPrice > 0) && (
                                        <span className="text-[10px] text-gray-400 line-through">
                                          {currencySymbol}{s.oldPrice.toFixed(2)}
                                        </span>
                                      )}
                                    </div>
                                    {Boolean(s.trackStock) && typeof s.stock === 'number' && (
                                      <div className="mt-1">
                                        <span className={cn(
                                          "text-[10px] font-black px-2 py-0.5 rounded-full border inline-flex items-center gap-1",
                                          s.stock <= 0 
                                            ? "bg-red-50 text-red-700 border-red-200" 
                                            : "bg-emerald-50 text-emerald-800 border-emerald-200"
                                        )}>
                                          {s.stock <= 0 ? 'Esgotado' : `${s.stock} pronta entrega`}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                                {isSelected && (
                                  <div className="w-5 h-5 rounded-full bg-black/5 flex items-center justify-center text-black shrink-0">
                                    <Check size={12} />
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (selectedProductForDetails.isCustomCake || selectedProductForDetails.priceType === 'consult' || (!selectedProductForDetails.price && !selectedProductForDetails.oldPrice)) ? (
                      <div className="space-y-1">
                        <span className="text-xl font-bold text-amber-950 block font-serif">
                          {settings.language === 'en' ? 'On Request' : 'A Consultar'}
                        </span>
                        <p className="text-[11px] text-black/60 font-semibold leading-relaxed">
                          {settings.language === 'en' 
                            ? 'Configure your preferences by clicking to add/customize.' 
                            : 'Personalize as especificações clicando para adicionar.'}
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-2">
                        <p className="text-2xl font-serif font-black text-black">
                          {currencySymbol}{(selectedProductForDetails.price > 0 ? selectedProductForDetails.price : (selectedProductForDetails.oldPrice || 0)).toFixed(2)}
                        </p>
                        {Boolean(selectedProductForDetails.price > 0 && selectedProductForDetails.oldPrice && selectedProductForDetails.oldPrice > 0) && (
                          <span className="text-sm line-through opacity-40">
                            {currencySymbol}{selectedProductForDetails.oldPrice.toFixed(2)}
                          </span>
                        )}
                      </div>
                    )}

                    {Boolean(selectedProductForDetails.trackStock) && typeof selectedProductForDetails.stock === 'number' && !(selectedProductForDetails.sizes && selectedProductForDetails.sizes.some(s => Boolean(s.trackStock) && typeof s.stock === 'number')) && (
                      <div className={cn(
                        "mt-3 p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border",
                        selectedProductForDetails.stock <= 0
                          ? "bg-red-50 text-red-700 border-red-200"
                          : "bg-emerald-50 text-emerald-800 border-emerald-200"
                      )}>
                        <Package size={15} />
                        <span>
                          {selectedProductForDetails.stock <= 0
                            ? 'Item esgotado para pronta entrega no momento.'
                            : `Disponível para pronta entrega: ${selectedProductForDetails.stock} unidade(s)`}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Extended Description Section */}
                  <div className="space-y-2 text-black">
                    <h3 className="text-xs font-black uppercase tracking-wider text-black/60">Descrição do Produto</h3>
                    <p className="text-sm leading-relaxed text-black/80 font-medium whitespace-pre-wrap">
                      {selectedProductForDetails.description || 'Nenhuma especificação detalhada fornecida.'}
                    </p>
                  </div>

                  {/* Tabela Nutricional */}
                  {hasFilledNutritionalInfo(selectedProductForDetails.nutritionalInfo) && (() => {
                    const info = selectedProductForDetails.nutritionalInfo!;

                    const hasAnyVd = Boolean(
                      info.caloriesVd || info.carbsVd || info.totalSugarsVd || info.addedSugarsVd ||
                      info.proteinsVd || info.totalFatVd || info.saturatedFatVd || info.transFatVd ||
                      info.fiberVd || info.sodiumVd
                    );
                    
                    return (
                      <div className="space-y-3 pt-4 border-t border-gray-200/40">
                        <h3 className="text-xs font-black uppercase tracking-wider text-black/60 flex items-center gap-1.5">
                          <svg className="w-4 h-4 text-green-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                          </svg>
                          Tabela Nutricional
                        </h3>
                        <div className="border-2 border-black rounded-xl p-3.5 bg-white shadow-sm font-sans max-w-md mx-auto text-black">
                          <p className="text-center font-black text-base uppercase tracking-wider border-b-2 border-black pb-1">
                            Informação Nutricional
                          </p>

                          {(info.servingsPerContainer || info.servingSize) && (
                            <div className="text-[11px] font-semibold border-b border-black py-1.5 space-y-0.5 text-gray-800">
                              {info.servingsPerContainer && (
                                <p>Porções por embalagem: <span className="font-bold text-black">{info.servingsPerContainer}</span></p>
                              )}
                              {info.servingSize && (
                                <p>Porção: <span className="font-bold text-black">{info.servingSize}</span></p>
                              )}
                            </div>
                          )}

                          <div className="text-xs divide-y divide-black/15 mt-1">
                            <div className="flex justify-between items-center py-1 font-black text-[11px] border-b-2 border-black">
                              <span>Item / Nutriente</span>
                              <div className="flex items-center gap-4">
                                <span className="text-right">Qtd.</span>
                                {hasAnyVd && <span className="w-12 text-right">% VD*</span>}
                              </div>
                            </div>

                            {/* Valor Energético */}
                            {info.calories && (
                              <div className="flex justify-between items-center py-1 font-bold">
                                <span>Valor energético (kcal)</span>
                                <div className="flex items-center gap-4">
                                  <span className="text-right">{info.calories} kcal</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.caloriesVd ? `${info.caloriesVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Carboidratos */}
                            {(info.carbohydrates || info.carbs) && (
                              <div className="flex justify-between items-center py-1 font-bold">
                                <span>Carboidratos (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="text-right">{info.carbs || info.carbohydrates} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.carbsVd ? `${info.carbsVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Açúcares Totais */}
                            {info.totalSugars && (
                              <div className="flex justify-between items-center py-1 pl-3 text-gray-800">
                                <span>↳ Açúcares totais (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="font-semibold text-right">{info.totalSugars} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.totalSugarsVd ? `${info.totalSugarsVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Açúcares Adicionados */}
                            {info.addedSugars && (
                              <div className="flex justify-between items-center py-1 pl-3 text-gray-800">
                                <span>↳ Açúcares adicionados (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="font-semibold text-right">{info.addedSugars} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.addedSugarsVd ? `${info.addedSugarsVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Proteínas */}
                            {info.proteins && (
                              <div className="flex justify-between items-center py-1 font-bold">
                                <span>Proteínas (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="text-right">{info.proteins} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.proteinsVd ? `${info.proteinsVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Gorduras Totais */}
                            {info.totalFat && (
                              <div className="flex justify-between items-center py-1 font-bold">
                                <span>Gorduras totais (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="text-right">{info.totalFat} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.totalFatVd ? `${info.totalFatVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Gorduras Saturadas */}
                            {info.saturatedFat && (
                              <div className="flex justify-between items-center py-1 pl-3 text-gray-800">
                                <span>↳ Gorduras saturadas (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="font-semibold text-right">{info.saturatedFat} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.saturatedFatVd ? `${info.saturatedFatVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Gorduras Trans */}
                            {info.transFat && (
                              <div className="flex justify-between items-center py-1 pl-3 text-gray-800">
                                <span>↳ Gorduras trans (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="font-semibold text-right">{info.transFat} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.transFatVd ? `${info.transFatVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Fibras */}
                            {info.fiber && (
                              <div className="flex justify-between items-center py-1 font-bold">
                                <span>Fibra alimentar (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="text-right">{info.fiber} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.fiberVd ? `${info.fiberVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Sódio */}
                            {info.sodium && (
                              <div className="flex justify-between items-center py-1 font-bold">
                                <span>Sódio (mg)</span>
                                <div className="flex items-center gap-4">
                                  <span className="text-right">{info.sodium} mg</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.sodiumVd ? `${info.sodiumVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}
                          </div>

                          <p className="text-[9px] text-gray-500 mt-2 text-center leading-tight">
                            * Percentual de valores diários (% VD) fornecidos pela porção.
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Custom Cake Options in Details Modal */}
                  {selectedProductForDetails.isCustomCake && (
                    <div className="border-t border-gray-200/30 pt-6 space-y-6">
                      <h4 className="text-sm font-black uppercase tracking-wider text-black/60">Personalização do Bolo</h4>
                      
                      {/* Size Selection */}
                      {cakeSizesList.length > 0 && (
                        <div className="space-y-3">
                          <p className="text-xs font-bold text-black/60">Tamanho / Fatias / Peso</p>
                          <div className="grid grid-cols-1 gap-2">
                            {cakeSizesList.map((sizeOpt, idx) => {
                              const isSelected = selectedCakeSize === sizeOpt;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => setSelectedCakeSize(sizeOpt)}
                                  className={cn(
                                    "p-3 rounded-xl border-2 transition-all flex justify-between items-center w-full text-left font-bold text-xs cursor-pointer",
                                    isSelected 
                                      ? "shadow-md scale-[1.01]" 
                                      : "bg-white border-gray-200 hover:border-gray-300 text-black"
                                  )}
                                  style={{ 
                                    backgroundColor: isSelected ? (settings.primaryColor || '#865d39') : '#ffffff',
                                    color: isSelected ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                    borderColor: settings.primaryColor || '#865d39'
                                  }}
                                >
                                  <span>{sizeOpt}</span>
                                  {isSelected && <Check size={12} />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Dough Selection */}
                      {cakeDoughsList.length > 0 && (
                        <div className="space-y-3">
                          <p className="text-xs font-bold text-black/60">Seleção de Massa</p>
                          <div className="grid grid-cols-2 gap-2">
                            {cakeDoughsList.map((doughOpt, idx) => {
                              const isSelected = selectedDough === doughOpt;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => setSelectedDough(doughOpt)}
                                  className={cn(
                                    "p-2.5 rounded-xl border-2 transition-all text-center text-xs font-bold w-full cursor-pointer",
                                    isSelected 
                                      ? "shadow-md" 
                                      : "bg-white border-gray-200 hover:border-gray-300 text-black"
                                  )}
                                  style={{ 
                                    backgroundColor: isSelected ? (settings.primaryColor || '#865d39') : '#ffffff',
                                    color: isSelected ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                    borderColor: settings.primaryColor || '#865d39'
                                  }}
                                >
                                  {doughOpt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Fillings Selection */}
                      {cakeFillingsList.length > 0 && (
                        <div className="space-y-3">
                          <div className="flex justify-between items-baseline">
                            <p className="text-xs font-bold text-black/60">Opções de Recheio</p>
                            <span className="text-[10px] text-gray-500 font-bold">Escolha até {settings.cakeFillingsMax || 2}</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {cakeFillingsList.map((fillingOpt, idx) => {
                              const isSelected = selectedFillings.includes(fillingOpt);
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => {
                                    if (isSelected) {
                                      setSelectedFillings(selectedFillings.filter(f => f !== fillingOpt));
                                    } else {
                                      const maxFillings = settings.cakeFillingsMax || 2;
                                      if (selectedFillings.length >= maxFillings) {
                                        toast.error(`Você pode escolher no máximo ${maxFillings} recheios!`);
                                        return;
                                      }
                                      setSelectedFillings([...selectedFillings, fillingOpt]);
                                    }
                                  }}
                                  className={cn(
                                    "p-2.5 rounded-xl border-2 transition-all flex items-center justify-between font-bold text-xs cursor-pointer",
                                    isSelected 
                                      ? "shadow-md" 
                                      : "bg-white border-gray-200 hover:border-gray-300 text-black"
                                  )}
                                  style={{ 
                                    backgroundColor: isSelected ? (settings.primaryColor || '#865d39') : '#ffffff',
                                    color: isSelected ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                    borderColor: settings.primaryColor || '#865d39'
                                  }}
                                >
                                  <span>{fillingOpt}</span>
                                  {isSelected && <Check size={12} />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Toppings Selection */}
                      {cakeToppingsList.length > 0 && (
                        <div className="space-y-3">
                          <p className="text-xs font-bold text-black/60">Seleção de Cobertura</p>
                          <div className="grid grid-cols-2 gap-2">
                            {cakeToppingsList.map((toppingOpt, idx) => {
                              const isSelected = selectedTopping === toppingOpt;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => setSelectedTopping(toppingOpt)}
                                  className={cn(
                                    "p-2.5 rounded-xl border-2 transition-all text-center text-xs font-bold w-full cursor-pointer",
                                    isSelected 
                                      ? "shadow-md" 
                                      : "bg-white border-gray-200 hover:border-gray-300 text-black"
                                  )}
                                  style={{ 
                                    backgroundColor: isSelected ? (settings.primaryColor || '#865d39') : '#ffffff',
                                    color: isSelected ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                    borderColor: settings.primaryColor || '#865d39'
                                  }}
                                >
                                  {toppingOpt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Topper Selection */}
                      {cakeToppersList.length > 0 && (
                        <div className="space-y-3">
                          <p className="text-xs font-bold text-black/60">Topo de Bolo</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {cakeToppersList.map((topperOpt, idx) => {
                              const isSelected = selectedTopper === topperOpt;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => setSelectedTopper(topperOpt)}
                                  className={cn(
                                    "p-2.5 rounded-xl border-2 transition-all text-center text-xs font-bold w-full cursor-pointer",
                                    isSelected 
                                      ? "shadow-md" 
                                      : "bg-white border-gray-200 hover:border-gray-300 text-black"
                                  )}
                                  style={{ 
                                    backgroundColor: isSelected ? (settings.primaryColor || '#865d39') : '#ffffff',
                                    color: isSelected ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                    borderColor: settings.primaryColor || '#865d39'
                                  }}
                                >
                                  {topperOpt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Style Selection Reference */}
                      {selectedProductForDetails.cakeGalleryId && (
                        (() => {
                          const associatedGallery = galleries.find(g => g.id === selectedProductForDetails.cakeGalleryId);
                          const validImages = associatedGallery?.images?.filter(img => img && img.trim() !== '') || [];
                          if (validImages.length === 0) return null;
                          
                          const noStyleText = selectedStyleNumber === null ? 'Selecionado: Base Tradicional' : 'Selecionar: Base Tradicional';

                          return (
                            <div className="space-y-3 pt-2">
                              <p className="text-xs font-bold text-black/60">Estilo do Bolo / Referência Visual</p>
                              <div className="w-full mb-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedStyleNumber(null)}
                                  className={cn(
                                    "w-full py-2.5 rounded-xl font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-2 border-2 cursor-pointer uppercase",
                                    selectedStyleNumber === null
                                      ? "shadow-md text-white border-transparent"
                                      : "bg-white border-gray-200 hover:border-gray-300 text-black"
                                  )}
                                  style={{
                                    backgroundColor: selectedStyleNumber === null ? (settings.primaryColor || '#865d39') : '#ffffff',
                                    color: selectedStyleNumber === null ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                    borderColor: settings.primaryColor || '#865d39'
                                  }}
                                >
                                  {selectedStyleNumber === null ? <Check size={12} /> : <X size={12} />}
                                  <span>{noStyleText}</span>
                                </button>
                              </div>

                              <div className="grid grid-cols-3 gap-2">
                                {associatedGallery?.images?.map((img, idx) => {
                                  if (!img || img.trim() === '') return null;
                                  const isSelected = selectedStyleNumber === (idx + 1);
                                  return (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => setSelectedStyleNumber(idx + 1)}
                                      className={cn(
                                        "relative aspect-square rounded-xl overflow-hidden border-2 transition-all bg-white p-0 text-left cursor-pointer",
                                        isSelected ? "scale-[1.01]" : "border-gray-200 hover:border-gray-300"
                                      )}
                                      style={{ borderColor: isSelected ? (settings.primaryColor || '#865d39') : 'transparent' }}
                                    >
                                      <img
                                        src={img}
                                        alt={`Style ${idx + 1}`}
                                        className="w-full h-full object-cover"
                                        referrerPolicy="no-referrer"
                                      />
                                      <div className="absolute top-1 left-1 bg-black/75 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full z-10">
                                        #{idx + 1}
                                      </div>
                                      {isSelected && (
                                        <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                                          <div className="w-6 h-6 rounded-full flex items-center justify-center" style={{ backgroundColor: settings.primaryColor || '#865d39', color: getContrastText(settings.primaryColor || '#865d39') }}>
                                            <Check size={12} />
                                          </div>
                                        </div>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()
                      )}
                    </div>
                  )}

                  {/* Customizable Meal Options in Details Modal */}
                  {selectedProductForDetails.isMeal && (() => {
                    const hasExclusions = !!(selectedProductForDetails.ingredients && selectedProductForDetails.ingredients.split(',').map(i => i.trim()).filter(Boolean).length > 0);
                    const hasSides = !!(selectedProductForDetails.allowedSides && selectedProductForDetails.allowedSides.filter(id => sides.some(s => s.id === id)).length > 0);
                    if (!hasExclusions && !hasSides) return null;
                    return (
                      <div className="border-t border-gray-200/30 pt-6 space-y-6">
                        <h4 className="text-sm font-black uppercase tracking-wider text-black/60">Personalizar Refeição</h4>
                        
                        {/* Exclusions */}
                        {selectedProductForDetails.ingredients && (() => {
                          const ingredientsList = selectedProductForDetails.ingredients
                            .split(',')
                            .map(i => i.trim())
                            .filter(Boolean);
                          if (ingredientsList.length === 0) return null;
                          return (
                            <div className="space-y-3">
                              <p className="text-xs font-bold text-black/60">{t.excludeIngredients}</p>
                              <div className="flex flex-wrap gap-1.5">
                                {ingredientsList.map((ingredient, idx) => {
                                  const isSelected = mealSelections.removals.includes(ingredient);
                                  return (
                                    <button 
                                      key={idx}
                                      type="button"
                                      onClick={() => {
                                        if (isSelected) {
                                          setMealSelections({
                                            ...mealSelections,
                                            removals: mealSelections.removals.filter(r => r !== ingredient)
                                          });
                                        } else {
                                          setMealSelections({
                                            ...mealSelections,
                                            removals: [...mealSelections.removals, ingredient]
                                          });
                                        }
                                      }}
                                      className={cn(
                                        "px-3 py-1.5 rounded-full border-2 font-bold transition-all text-xs cursor-pointer",
                                        isSelected 
                                          ? "bg-red-500 border-red-500 text-white shadow-sm" 
                                          : "bg-white border-gray-200 text-black"
                                      )}
                                    >
                                      {ingredient}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Sides and Swaps */}
                        {selectedProductForDetails.allowedSides && selectedProductForDetails.allowedSides.length > 0 && (
                          (() => {
                            const allowedSidesList = (selectedProductForDetails.allowedSides || [])
                              .map(id => sides.find(s => s.id === id))
                              .filter(Boolean) as Side[];
                            
                            const regularSides = allowedSidesList.filter(s => s.type !== 'swap');
                            const swapSides = allowedSidesList.filter(s => s.type === 'swap');

                            if (regularSides.length === 0 && swapSides.length === 0) return null;

                            const renderSideItem = (side: Side) => {
                              const qty = sideQuantities[side.id] || 0;
                              return (
                                <div 
                                  key={side.id}
                                  className={cn(
                                    "p-3 rounded-xl border border-gray-200 font-bold transition-all flex justify-between items-center bg-white text-xs text-black shadow-sm"
                                  )}
                                >
                                  <div className="flex flex-col min-w-0 pr-2">
                                    <span className="font-bold text-black truncate">{side.name}</span>
                                    <span className="text-[10px] text-gray-500 font-extrabold mt-0.5">
                                      {side.price > 0 ? `+ ${currencySymbol}${side.price.toFixed(2)}` : 'Grátis'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2.5">
                                    <button 
                                      type="button"
                                      onClick={() => setSideQuantities(prev => ({ ...prev, [side.id]: Math.max(0, (prev[side.id] || 0) - 1) }))}
                                      className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-black active:scale-95 transition-transform cursor-pointer border border-gray-200 focus:outline-none"
                                    >
                                      <Minus size={12} />
                                    </button>
                                    <span className="w-4 text-center font-bold text-black">{qty}</span>
                                    <button 
                                      type="button"
                                      onClick={() => setSideQuantities(prev => ({ ...prev, [side.id]: (prev[side.id] || 0) + 1 }))}
                                      className="w-7 h-7 rounded-full flex items-center justify-center active:scale-95 transition-transform cursor-pointer focus:outline-none"
                                      style={{ backgroundColor: settings.primaryColor || '#865d39', color: getContrastText(settings.primaryColor || '#865d39') }}
                                    >
                                      <Plus size={12} />
                                    </button>
                                  </div>
                                </div>
                              );
                            };

                            return (
                              <div className="space-y-4">
                                {regularSides.length > 0 && (
                                  <div className="space-y-2">
                                    <p className="text-xs font-bold text-black/60">{t.chooseSides}</p>
                                    <div className="grid grid-cols-1 gap-1.5">
                                      {regularSides.map(renderSideItem)}
                                    </div>
                                  </div>
                                )}
                                {swapSides.length > 0 && (
                                  <div className="space-y-2">
                                    <p className="text-xs font-bold text-amber-800">
                                      Opções de Troca
                                    </p>
                                    <div className="grid grid-cols-1 gap-1.5">
                                      {swapSides.map(renderSideItem)}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })()
                        )}
                      </div>
                    );
                  })()}

                  {/* Customizable Sandwich Options in Details Modal */}
                  {selectedProductForDetails.isCustomSandwich && (
                    <div className="border-t border-gray-200/30 pt-6 space-y-6">
                      <h4 className="text-sm font-black uppercase tracking-wider text-black/60">
                        {settings.language === 'en' ? 'Marmita State Option (Frozen / Natural / Fresh)' : 'Opção de Estado da Marmita (Congelada / Natural / Fresca)'}
                      </h4>
                      
                      {/* Fillings Selection for Custom Sandwich */}
                      {selectedProductForDetails.customFillings && (() => {
                        const fillingsList = selectedProductForDetails.customFillings
                          .split(',')
                          .map(f => f.trim())
                          .filter(Boolean);
                        if (fillingsList.length === 0) return null;
                        return (
                          <div className="space-y-4">
                            <p className="text-xs font-bold text-black/60">
                              {settings.language === 'en' ? 'Select Quantities per Option' : 'Selecione as Quantidades por Opção'}
                            </p>
                            <div className="grid grid-cols-1 gap-2.5">
                              {fillingsList.map((fillingOpt, idx) => {
                                const qty = sandwichFillingQuantities[fillingOpt] || 0;
                                return (
                                  <div
                                    key={idx}
                                    className="p-3.5 rounded-2xl border transition-all flex items-center justify-between font-bold text-xs bg-white/70 border-white/25 shadow-sm"
                                  >
                                    <span className="text-sm font-bold text-black">{fillingOpt}</span>
                                    
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={qty === 0}
                                        onClick={() => {
                                          setSandwichFillingQuantities(prev => ({
                                            ...prev,
                                            [fillingOpt]: Math.max(0, qty - 1)
                                          }));
                                        }}
                                        className={cn(
                                          "w-7 h-7 rounded-full bg-white flex items-center justify-center text-black border border-gray-200 shadow-xs cursor-pointer active:scale-95 transition-all text-xs font-bold",
                                          qty === 0 ? "opacity-30 cursor-not-allowed" : "hover:bg-gray-50"
                                        )}
                                      >
                                        <Minus size={12} />
                                      </button>
                                      <span className="text-xs font-black min-w-[16px] text-center text-black">{qty}</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSandwichFillingQuantities(prev => ({
                                            ...prev,
                                            [fillingOpt]: qty + 1
                                          }));
                                        }}
                                        className="w-7 h-7 rounded-full flex items-center justify-center text-white shadow-xs cursor-pointer active:scale-95 transition-all text-xs font-bold"
                                        style={{ backgroundColor: settings.primaryColor || '#865d39' }}
                                      >
                                        <Plus size={12} />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Sticky Action Block */}
              <div className="p-4 pb-6 md:p-6 bg-white/40 border-t border-white/20 flex flex-col gap-4">
                {(() => {
                  const isCustomSandwichOpt = !!selectedProductForDetails.isCustomSandwich;
                  const showGlobalQuantity = !isCustomSandwichOpt;
                  const selectedSizeStock = selectedSize && Boolean(selectedSize.trackStock) && typeof selectedSize.stock === 'number' ? selectedSize.stock : undefined;
                  const maxStock = typeof selectedSizeStock === 'number'
                    ? selectedSizeStock
                    : (Boolean(selectedProductForDetails.trackStock) && typeof selectedProductForDetails.stock === 'number') 
                      ? selectedProductForDetails.stock 
                      : 9999;

                  if (!showGlobalQuantity) return null;

                  return (
                    <div id="details-modal-qty-container" className="flex items-center justify-between bg-white/50 p-3 rounded-xl border border-white/10">
                      <span id="details-modal-qty-label" className="text-xs font-bold text-black uppercase tracking-wider">
                        {settings.language === 'en' ? 'Quantity' : 'Quantidade'}
                      </span>
                      <div className="flex items-center gap-2.5">
                        <button
                          id="details-modal-qty-dec-btn"
                          type="button"
                          onClick={() => setCustomItemQuantity(prev => Math.max(1, prev - 1))}
                          className="w-8 h-8 rounded-full bg-white hover:bg-gray-50 flex items-center justify-center text-black shadow-sm cursor-pointer active:scale-95 transition-all text-sm font-bold border border-gray-200"
                        >
                          <Minus size={14} />
                        </button>
                        <span id="details-modal-qty-value" className="text-sm font-black min-w-[20px] text-center text-black">{customItemQuantity}</span>
                        <button
                          id="details-modal-qty-inc-btn"
                          type="button"
                          disabled={customItemQuantity >= maxStock}
                          onClick={() => setCustomItemQuantity(prev => Math.min(maxStock, prev + 1))}
                          className={cn(
                            "w-8 h-8 rounded-full flex items-center justify-center text-white shadow-md cursor-pointer active:scale-95 transition-all text-sm font-bold",
                            customItemQuantity >= maxStock ? "opacity-50 cursor-not-allowed" : ""
                          )}
                          style={{ backgroundColor: settings.primaryColor || '#865d39' }}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {(() => {
                  const hasSizesOpt = !!(selectedProductForDetails.sizes && selectedProductForDetails.sizes.length > 0);
                  const hasExclusionsOpt = !!(selectedProductForDetails.isMeal && selectedProductForDetails.ingredients && selectedProductForDetails.ingredients.split(',').map(i => i.trim()).filter(Boolean).length > 0);
                  const hasSidesOpt = !!(selectedProductForDetails.isMeal && selectedProductForDetails.allowedSides && selectedProductForDetails.allowedSides.filter(id => sides.some(s => s.id === id)).length > 0);
                  const isCustomCakeOpt = !!selectedProductForDetails.isCustomCake;
                  const isCustomSandwichOpt = !!selectedProductForDetails.isCustomSandwich;

                  const selectedSizeStock = selectedSize && Boolean(selectedSize.trackStock) && typeof selectedSize.stock === 'number' ? selectedSize.stock : undefined;
                  const isOutOfStock = typeof selectedSizeStock === 'number'
                    ? selectedSizeStock <= 0
                    : Boolean(selectedProductForDetails.trackStock && typeof selectedProductForDetails.stock === 'number' && selectedProductForDetails.stock <= 0);

                  const isCakeIncomplete = selectedProductForDetails.isCustomCake && (
                    (cakeSizesList.length > 0 && !selectedCakeSize) ||
                    (cakeDoughsList.length > 0 && !selectedDough) ||
                    (cakeFillingsList.length > 0 && selectedFillings.length === 0) ||
                    (cakeToppingsList.length > 0 && !selectedTopping) ||
                    (cakeToppersList.length > 0 && !selectedTopper)
                  );

                  const isSandwichIncomplete = selectedProductForDetails.isCustomSandwich && (
                    (Object.values(sandwichFillingQuantities) as number[]).reduce((sum, q) => sum + q, 0) === 0
                  );

                  const basePrice = (selectedProductForDetails.sizes && selectedProductForDetails.sizes.length > 0 && selectedSize) 
                    ? selectedSize.price 
                    : (selectedProductForDetails.price > 0 ? selectedProductForDetails.price : (selectedProductForDetails.oldPrice || 0));
                  
                  const sidesPrice = Object.entries(sideQuantities).reduce((sum, [id, qty]) => {
                    const side = sides.find(s => s.id === id);
                    return sum + (side ? side.price * (qty as number) : 0);
                  }, 0);

                  const totalPrice = basePrice + sidesPrice;

                  const getButtonLabel = () => {
                    if (isOutOfStock) {
                      return 'Pronta Entrega Esgotada';
                    }
                    if (isCustomCakeOpt && isCakeIncomplete) {
                      return 'Complete as opções primeiro';
                    }
                    if (selectedProductForDetails.isCustomSandwich && isSandwichIncomplete) {
                      return 'Selecione a opção primeiro';
                    }
                    return 'Adicionar ao Pedido';
                  };

                  const isDisabled = isOutOfStock || !!isCakeIncomplete || !!isSandwichIncomplete;

                  const totalQty = selectedProductForDetails.isCustomSandwich
                    ? (Object.values(sandwichFillingQuantities) as number[]).reduce((sum, q) => sum + q, 0)
                    : customItemQuantity;

                  return (
                    <div className="flex gap-3 items-center">
                      <button
                        type="button"
                        onClick={() => setSelectedProductForDetails(null)}
                        className="px-5 py-3 rounded-xl border border-black/10 bg-white hover:bg-gray-50 text-black font-serif font-bold text-xs cursor-pointer transition-all border-0 focus:outline-none"
                      >
                        Fechar
                      </button>
                      <button
                        type="button"
                        disabled={isDisabled}
                        onClick={() => {
                          if (isOutOfStock) return;
                          const requiresFullCustomization = hasSizesOpt || hasExclusionsOpt || hasSidesOpt || isCustomCakeOpt || isCustomSandwichOpt;
                          if (requiresFullCustomization) {
                            addDetailedProductToCart(selectedProductForDetails);
                          } else {
                            addToCart(selectedProductForDetails, customItemQuantity);
                            setSelectedProductForDetails(null);
                            toast.success('Adicionado com sucesso ao pedido!');
                          }
                        }}
                        className={cn(
                          "flex-grow py-3 px-5 rounded-xl font-serif font-bold text-xs shadow-md transition-all text-center border-0 focus:outline-none cursor-pointer flex justify-center items-center gap-1.5",
                          isDisabled ? "opacity-50 cursor-not-allowed" : "hover:brightness-110 active:scale-95"
                        )}
                        style={{ backgroundColor: settings.primaryColor || '#865d39', color: getContrastText(settings.primaryColor || '#865d39') }}
                      >
                        <span>{getButtonLabel()}</span>
                        {!isOutOfStock && totalPrice > 0 && (
                          <span className="opacity-80 font-normal">
                            ({currencySymbol}{(totalPrice * totalQty).toFixed(2)})
                          </span>
                        )}
                      </button>
                    </div>
                  );
                })()}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* COMBO SELECTION MODAL */}
      <AnimatePresence>
        {selectedComboProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedComboProduct(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-2xl bg-[#ece6db] rounded-[2rem] shadow-2xl overflow-hidden flex flex-col max-h-[92vh] z-10 border border-white/40"
            >
              {/* Header */}
              <div className="p-4 sm:p-5 border-b border-amber-900/10 bg-white/80 backdrop-blur-md relative">
                {/* Close button with fixed position so it never squishes title or price */}
                <button 
                  onClick={() => setSelectedComboProduct(null)} 
                  className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 p-2 bg-black/5 hover:bg-black/10 rounded-full transition-colors text-gray-600 hover:text-black cursor-pointer z-10 flex items-center justify-center border-0"
                  aria-label="Fechar"
                >
                  <X size={20} />
                </button>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pr-9 sm:pr-10">
                  {/* Combo Product info */}
                  <div className="flex items-center gap-3 min-w-0">
                    {selectedComboProduct.image && (
                      <img 
                        src={selectedComboProduct.image} 
                        alt={selectedComboProduct.title} 
                        className="w-13 h-13 sm:w-16 sm:h-16 rounded-2xl object-cover border border-amber-900/10 shrink-0 shadow-xs" 
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-950 border border-amber-500/25">
                          Combo Personalizável
                        </span>
                        {(() => {
                          const isFixed = selectedComboProduct.comboPricingType === 'fixed' || (selectedComboProduct.priceType !== 'starting' && selectedComboProduct.comboPricingType !== 'variable');
                          return isFixed ? (
                            <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-200">
                              Preço Fixo Fechado
                            </span>
                          ) : null;
                        })()}
                      </div>
                      <h3 className="font-serif font-black text-base sm:text-xl text-gray-950 leading-tight">
                        {selectedComboProduct.title}
                      </h3>
                      {Boolean(selectedComboProduct.description && selectedComboProduct.description.trim()) && (
                        <p className="text-xs text-gray-600 line-clamp-1 mt-0.5 hidden sm:block">
                          {selectedComboProduct.description.trim()}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Pricing info */}
                  <div className="flex items-baseline sm:flex-col sm:items-end justify-between sm:justify-center border-t sm:border-t-0 border-amber-900/10 pt-2 sm:pt-0 shrink-0">
                    {(() => {
                      const isFixed = selectedComboProduct.comboPricingType === 'fixed' || (selectedComboProduct.priceType !== 'starting' && selectedComboProduct.comboPricingType !== 'variable');
                      const fixedPrice = (selectedComboProduct.price > 0 ? selectedComboProduct.price : (selectedComboProduct.oldPrice || 0));
                      const currentCalculatedTotal = getComboSelectionsList(comboSelections).reduce((acc, item) => {
                        const unitPrice = item.size ? item.size.price : (item.dish.price > 0 ? item.dish.price : (item.dish.oldPrice || 0));
                        return acc + (unitPrice * item.quantity);
                      }, 0);

                      if (isFixed) {
                        const hasOldPrice = Boolean(selectedComboProduct.oldPrice && selectedComboProduct.oldPrice > fixedPrice);
                        return (
                          <>
                            <span className="text-[10px] uppercase font-black tracking-wider text-gray-500 sm:mb-0.5">
                              Valor Total do Combo
                            </span>
                            <div className="flex items-baseline gap-2">
                              {hasOldPrice && (
                                <span className="text-xs line-through text-gray-400 font-bold">
                                  {currencySymbol} {selectedComboProduct.oldPrice!.toFixed(2)}
                                </span>
                              )}
                              <span className="font-serif font-black text-xl sm:text-2xl text-amber-950 whitespace-nowrap">
                                {currencySymbol} {fixedPrice.toFixed(2)}
                              </span>
                            </div>
                          </>
                        );
                      }

                      const hasOldPrice = Boolean(selectedComboProduct.oldPrice && selectedComboProduct.oldPrice > 0);
                      return (
                        <>
                          <span className="text-[10px] uppercase font-black tracking-wider text-gray-500 sm:mb-0.5">
                            {currentCalculatedTotal > 0 ? 'Total do Combo' : 'A partir de'}
                          </span>
                          <div className="flex items-baseline gap-2">
                            {hasOldPrice && (
                              <span className="text-xs line-through text-gray-400 font-bold">
                                {currencySymbol} {selectedComboProduct.oldPrice!.toFixed(2)}
                              </span>
                            )}
                            <span className="font-serif font-black text-xl sm:text-2xl text-amber-950 whitespace-nowrap">
                              {currencySymbol} {currentCalculatedTotal > 0 ? currentCalculatedTotal.toFixed(2) : getComboStartingPrice(selectedComboProduct).toFixed(2)}
                            </span>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Progress & Target Lock Banner */}
              {(() => {
                const isWeightCombo = Boolean(selectedComboProduct.weight || selectedComboProduct.id.startsWith('weight-combo-'));
                const targetQty = Number(selectedComboProduct.comboQuantity) || 5;
                const currentTotal = getComboSelectionsList(comboSelections).reduce((a, b) => a + b.quantity, 0);
                const isComplete = isWeightCombo ? (currentTotal === targetQty) : (currentTotal >= targetQty);
                const remaining = targetQty - currentTotal;
                const progressPct = Math.min(100, (currentTotal / targetQty) * 100);

                return (
                  <div className={cn(
                    "px-4 py-3 sm:py-3.5 transition-colors border-b space-y-2.5",
                    isComplete 
                      ? "bg-emerald-50 border-emerald-200 text-emerald-950" 
                      : "bg-amber-50/90 border-amber-200/80 text-amber-950"
                  )}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={cn(
                          "w-2 h-2 rounded-full shrink-0",
                          isComplete ? "bg-emerald-600 animate-pulse" : "bg-amber-600"
                        )} />
                        <span className="text-xs sm:text-sm font-black uppercase tracking-wide text-gray-900">
                          {isComplete 
                            ? (isWeightCombo ? '✓ Pacote Completo!' : `✓ Mínimo de ${targetQty} atingido!`)
                            : isWeightCombo
                              ? `Escolha os sabores (${selectedComboProduct.weight}):`
                              : `Monte seu combo (mínimo de ${targetQty} marmitas):`}
                        </span>
                      </div>
                      <span className={cn(
                        "inline-flex items-center justify-center px-3 py-1 rounded-full text-xs font-black tracking-wide shrink-0 whitespace-nowrap self-start sm:self-auto border",
                        isComplete 
                          ? "bg-emerald-200 text-emerald-900 border-emerald-300" 
                          : "bg-amber-200/90 text-amber-950 border-amber-300/80 shadow-xs"
                      )}>
                        {isWeightCombo 
                          ? `${currentTotal} de ${targetQty} marmitas selecionadas`
                          : `${currentTotal} selecionada(s) (mínimo ${targetQty})`}
                      </span>
                    </div>

                    {/* Visual Progress Bar */}
                    <div className="w-full h-2.5 bg-black/10 rounded-full overflow-hidden">
                      <div 
                        className={cn(
                          "h-full transition-all duration-300 rounded-full",
                          isComplete ? "bg-emerald-600" : "bg-amber-600"
                        )}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>

                    <p className="text-xs font-medium leading-normal">
                      {isWeightCombo ? (
                        isComplete ? (
                          <span className="text-emerald-900 font-bold">
                            Pronto! Você selecionou exatamente as {targetQty} marmitas do pacote.
                          </span>
                        ) : remaining > 0 ? (
                          <span className="text-amber-950">
                            Faltam <strong className="text-amber-950 font-black">{remaining} marmita(s)</strong> para completar seu pacote de {targetQty}.
                          </span>
                        ) : (
                          <span className="text-red-700 font-bold">
                            Você ultrapassou o limite do pacote! Remova {Math.abs(remaining)} marmita(s).
                          </span>
                        )
                      ) : (
                        isComplete ? (
                          <span className="text-emerald-900 font-bold">
                            Mínimo atingido! Você selecionou {currentTotal} marmitas. Pode adicionar mais sabores se desejar ou concluir o pedido.
                          </span>
                        ) : (
                          <span className="text-amber-950">
                            Faltam <strong className="text-amber-950 font-black">{remaining} marmita(s)</strong> para atingir a quantidade mínima de {targetQty}.
                          </span>
                        )
                      )}
                    </p>
                  </div>
                );
              })()}

              {/* Body: Search and Dishes List */}
              <div className="p-4 sm:p-5 overflow-y-auto flex-grow space-y-4">
                {Boolean(selectedComboProduct.description && selectedComboProduct.description.trim()) && (
                  <p className="text-xs text-gray-600 italic bg-white/40 p-2.5 rounded-xl border border-black/5">
                    {selectedComboProduct.description.trim()}
                  </p>
                )}

                {/* Filter Search */}
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                  <input
                    type="text"
                    placeholder="Buscar prato ou sabor..."
                    value={comboSearchTerm}
                    onChange={e => setComboSearchTerm(e.target.value)}
                    className="w-full p-2.5 pl-9 text-xs rounded-xl border border-gray-300 bg-white text-black font-medium focus:ring-2 focus:ring-amber-800/30"
                  />
                </div>

                {/* List of Dishes */}
                {(() => {
                  const targetQty = Number(selectedComboProduct.comboQuantity) || 5;
                  const currentTotal = getComboSelectionsList(comboSelections).reduce((a, b) => a + b.quantity, 0);

                  const allowedIds = selectedComboProduct.comboAllowedProductIds;
                  let availableDishes = products
                    .filter(p => !p.isCombo && p.isActive !== false && (p.isActive as any) !== 'false' && (p.isActive as any) !== 0)
                    .sort((a, b) => {
                      const orderA = typeof a.order === 'number' ? a.order : 9999;
                      const orderB = typeof b.order === 'number' ? b.order : 9999;
                      if (orderA !== orderB) return orderA - orderB;
                      return a.title.localeCompare(b.title);
                    });

                  if (allowedIds && allowedIds.length > 0) {
                    availableDishes = availableDishes.filter(p => allowedIds.includes(p.id));
                  }

                  if (comboSearchTerm.trim()) {
                    const term = comboSearchTerm.toLowerCase();
                    availableDishes = availableDishes.filter(p => {
                      const cat = categories.find(c => c.id === p.categoryId)?.title?.toLowerCase() || '';
                      return p.title.toLowerCase().includes(term) || cat.includes(term) || (p.description || '').toLowerCase().includes(term);
                    });
                  }

                  if (availableDishes.length === 0) {
                    return (
                      <div className="text-center py-8 text-xs text-gray-500 font-medium bg-white/50 rounded-2xl border border-dashed border-gray-300 p-4">
                        Nenhum prato disponível para este combo no momento.
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      {availableDishes.map((dish) => {
                        const isWeightCombo = Boolean(selectedComboProduct.weight || selectedComboProduct.id.startsWith('weight-combo-'));
                        const isFixedOrWeightCombo = isWeightCombo || selectedComboProduct.comboPricingType === 'fixed' || (selectedComboProduct.priceType !== 'starting' && selectedComboProduct.comboPricingType !== 'variable');
                        const hasSizes = !isFixedOrWeightCombo && Boolean(dish.hasSizes && dish.sizes && dish.sizes.length > 0);
                        const dishTotalQty = getComboSelectionsList(comboSelections).reduce((sum, item) => {
                          return item.dish.id === dish.id ? sum + item.quantity : sum;
                        }, 0);

                        return (
                          <div 
                            key={dish.id}
                            className={cn(
                              "p-3.5 sm:p-4 rounded-2xl border transition-all flex flex-col gap-3",
                              dishTotalQty > 0 ? "bg-white border-amber-300 shadow-xs" : "bg-white/70 border-gray-200 hover:bg-white"
                            )}
                          >
                            {/* Top section: image, title, description, view details button */}
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden shrink-0 bg-gray-100 border border-gray-200">
                                {dish.image ? (
                                  <img src={dish.image} alt={dish.title} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-xs font-bold text-gray-400">🍽️</div>
                                )}
                              </div>

                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <h4 
                                    className="font-bold text-sm sm:text-base leading-snug break-words"
                                    style={{ color: settings.primaryColor || '#865d39' }}
                                  >
                                    {dish.title}
                                  </h4>
                                  {dishTotalQty > 0 && (
                                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                                      {dishTotalQty} no combo
                                    </span>
                                  )}
                                </div>

                                {dish.description && (
                                  <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
                                    {dish.description}
                                  </p>
                                )}

                                {/* Button to view full description and nutritional table */}
                                <button
                                  type="button"
                                  onClick={() => setSelectedDishForNutritionalInfo(dish)}
                                  className="text-xs font-bold underline hover:opacity-80 inline-flex items-center cursor-pointer pt-0.5"
                                  style={{ color: settings.primaryColor || '#865d39' }}
                                >
                                  <span>Ver detalhes</span>
                                </button>
                              </div>
                            </div>

                            {/* Sizes or Single Price row */}
                            {hasSizes ? (
                              <div className="pt-2 border-t border-gray-100 space-y-2">
                                <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider block">
                                  Escolha os tamanhos para esta marmita:
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {dish.sizes!.map((sizeOption, sIdx) => {
                                    const key = getComboItemKey(dish.id, sizeOption);
                                    const sizeQty = comboSelections[key]?.quantity || 0;
                                    const canAddMore = isWeightCombo ? (currentTotal < targetQty) : true;
                                    const hasStock = Boolean(sizeOption.trackStock) && typeof sizeOption.stock === 'number';
                                    const isStockOut = hasStock && (sizeOption.stock ?? 0) <= 0;
                                    const stockLimitReached = hasStock && sizeQty >= (sizeOption.stock ?? 0);

                                    return (
                                      <div 
                                        key={sizeOption.id || sIdx}
                                        className={cn(
                                          "flex items-center justify-between p-2 sm:p-2.5 rounded-xl border text-xs",
                                          sizeQty > 0 ? "bg-amber-50/70 border-amber-300 shadow-2xs" : "bg-gray-50/70 border-gray-200"
                                        )}
                                      >
                                        <div className="min-w-0 pr-2">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="font-bold text-gray-900">{sizeOption.name}</span>
                                            {hasStock && (
                                              <span className={cn(
                                                "text-[9px] font-bold px-1.5 py-0.2 rounded-full",
                                                isStockOut ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800"
                                              )}>
                                                {isStockOut ? 'Esgotado' : `${sizeOption.stock} pronta entrega`}
                                              </span>
                                            )}
                                          </div>
                                          <span className="text-[11px] font-bold text-gray-600 block">
                                            {(selectedComboProduct.comboPricingType === 'fixed' || (selectedComboProduct.priceType !== 'starting' && selectedComboProduct.comboPricingType !== 'variable')) ? (
                                              <span className="text-emerald-700 font-extrabold">Incluso no combo</span>
                                            ) : (
                                              `${currencySymbol}${sizeOption.price.toFixed(2)}`
                                            )}
                                          </span>
                                        </div>

                                        {/* Stepper */}
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <button
                                            type="button"
                                            disabled={sizeQty === 0}
                                            onClick={() => updateComboItemQuantity(dish, sizeOption, -1)}
                                            className={cn(
                                              "w-7 h-7 rounded-lg bg-white flex items-center justify-center text-gray-800 font-bold border border-gray-200 shadow-2xs cursor-pointer",
                                              sizeQty === 0 ? "opacity-30 cursor-not-allowed" : "hover:bg-gray-100 active:scale-95"
                                            )}
                                          >
                                            <Minus size={12} />
                                          </button>

                                          <span className="font-black text-xs min-w-[20px] text-center text-gray-900">
                                            {sizeQty}
                                          </span>

                                          <button
                                            type="button"
                                            disabled={!canAddMore || isStockOut || stockLimitReached}
                                            onClick={() => updateComboItemQuantity(dish, sizeOption, 1)}
                                            className={cn(
                                              "w-7 h-7 rounded-lg flex items-center justify-center font-bold text-white shadow-2xs transition-all cursor-pointer",
                                              (!canAddMore || isStockOut || stockLimitReached)
                                                ? "opacity-30 cursor-not-allowed bg-gray-400" 
                                                : "hover:brightness-110 active:scale-95"
                                            )}
                                            style={{ backgroundColor: (canAddMore && !isStockOut && !stockLimitReached) ? (settings.primaryColor || '#865d39') : undefined }}
                                          >
                                            <Plus size={12} />
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ) : (
                              <div className={cn(
                                "pt-2 border-t border-gray-100 flex items-center",
                                isFixedOrWeightCombo ? "justify-end" : "justify-between"
                              )}>
                                {!isFixedOrWeightCombo && (
                                  <div>
                                    <span className="text-xs font-bold text-gray-900">Preço:</span>
                                    <span className="text-xs font-bold text-gray-600 ml-1.5">
                                      {currencySymbol}{(dish.price > 0 ? dish.price : (dish.oldPrice || 0)).toFixed(2)}
                                    </span>
                                    {Boolean(dish.trackStock) && typeof dish.stock === 'number' && (
                                      <span className={cn(
                                        "text-[9px] font-bold px-1.5 py-0.5 rounded-full ml-2",
                                        dish.stock <= 0 ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800"
                                      )}>
                                        {dish.stock <= 0 ? 'Esgotado' : `${dish.stock} pronta entrega`}
                                      </span>
                                    )}
                                  </div>
                                )}

                                {(() => {
                                  const key = getComboItemKey(dish.id, undefined);
                                  const dishQty = comboSelections[key]?.quantity || 0;
                                  const canAddMore = isWeightCombo ? (currentTotal < targetQty) : true;
                                  const isStockOut = !isFixedOrWeightCombo && Boolean(dish.trackStock) && typeof dish.stock === 'number' && dish.stock <= 0;
                                  const stockLimitReached = !isFixedOrWeightCombo && Boolean(dish.trackStock) && typeof dish.stock === 'number' && dishQty >= dish.stock;

                                  return (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        disabled={dishQty === 0}
                                        onClick={() => updateComboItemQuantity(dish, undefined, -1)}
                                        className={cn(
                                          "w-7 h-7 rounded-lg bg-white flex items-center justify-center text-gray-800 font-bold border border-gray-200 shadow-2xs cursor-pointer",
                                          dishQty === 0 ? "opacity-30 cursor-not-allowed" : "hover:bg-gray-100 active:scale-95"
                                        )}
                                      >
                                        <Minus size={12} />
                                      </button>

                                      <span className="font-black text-xs min-w-[20px] text-center text-gray-900">
                                        {dishQty}
                                      </span>

                                      <button
                                        type="button"
                                        disabled={!canAddMore || isStockOut || stockLimitReached}
                                        onClick={() => updateComboItemQuantity(dish, undefined, 1)}
                                        className={cn(
                                          "w-7 h-7 rounded-lg flex items-center justify-center font-bold text-white shadow-2xs transition-all cursor-pointer",
                                          (!canAddMore || isStockOut || stockLimitReached)
                                            ? "opacity-30 cursor-not-allowed bg-gray-400" 
                                            : "hover:brightness-110 active:scale-95"
                                        )}
                                        style={{ backgroundColor: (canAddMore && !isStockOut && !stockLimitReached) ? (settings.primaryColor || '#865d39') : undefined }}
                                      >
                                        <Plus size={12} />
                                      </button>
                                    </div>
                                  );
                                })()}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Bottom Sticky Action */}
              {(() => {
                const isWeightCombo = Boolean(selectedComboProduct.weight || selectedComboProduct.id.startsWith('weight-combo-'));
                const targetQty = Number(selectedComboProduct.comboQuantity) || 5;
                const currentTotal = getComboSelectionsList(comboSelections).reduce((a, b) => a + b.quantity, 0);
                const isComplete = isWeightCombo ? (currentTotal === targetQty) : (currentTotal >= targetQty);
                const isFixed = isWeightCombo && (selectedComboProduct.comboPricingType === 'fixed' || (selectedComboProduct.priceType !== 'starting' && selectedComboProduct.comboPricingType !== 'variable'));
                const fixedPrice = (selectedComboProduct.price > 0 ? selectedComboProduct.price : (selectedComboProduct.oldPrice || 0));

                const currentCalculatedTotal = isFixed
                  ? fixedPrice
                  : getComboSelectionsList(comboSelections).reduce((acc, item) => {
                      const unitPrice = item.size ? item.size.price : (item.dish.price > 0 ? item.dish.price : (item.dish.oldPrice || 0));
                      return acc + (unitPrice * item.quantity);
                    }, 0);

                return (
                  <div className="p-4 sm:p-5 bg-white/70 border-t border-gray-200 flex gap-3 items-center">
                    <button
                      type="button"
                      onClick={() => setSelectedComboProduct(null)}
                      className="px-5 py-3 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs cursor-pointer transition-all"
                    >
                      Cancelar
                    </button>

                    <button
                      type="button"
                      disabled={!isComplete}
                      onClick={handleAddComboToCart}
                      className={cn(
                        "flex-grow py-3 px-5 rounded-xl font-bold text-xs sm:text-sm shadow-md transition-all text-center flex items-center justify-center gap-2 cursor-pointer",
                        !isComplete ? "opacity-50 cursor-not-allowed bg-gray-400 text-white" : "hover:brightness-110 active:scale-95"
                      )}
                      style={{ 
                        backgroundColor: isComplete ? (settings.primaryColor || '#865d39') : undefined,
                        color: isComplete ? getContrastText(settings.primaryColor || '#865d39') : undefined
                      }}
                    >
                      <span>
                        {isComplete 
                          ? `Adicionar Combo (${currentTotal} Marmitas • ${currencySymbol}${currentCalculatedTotal.toFixed(2)}) ao Pedido`
                          : (isWeightCombo 
                              ? `Selecione mais ${targetQty - currentTotal} marmita(s) para completar`
                              : `Selecione mais ${targetQty - currentTotal} marmita(s) para atingir o mínimo`)}
                      </span>
                    </button>
                  </div>
                );
              })()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DISH NUTRITIONAL & DESCRIPTION SUB-MODAL */}
      <AnimatePresence>
        {selectedDishForNutritionalInfo && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedDishForNutritionalInfo(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-lg bg-[#ece6db] rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-black font-sans force-dark-headings"
              style={{ '--text-color': '#000000' } as any}
            >
              {/* Close button top right overlay */}
              <button
                onClick={() => setSelectedDishForNutritionalInfo(null)}
                className="absolute top-4 right-4 z-10 p-2 bg-black/35 hover:bg-black/50 text-white backdrop-blur-sm rounded-full transition-all border-0 focus:outline-none cursor-pointer"
              >
                <X size={18} />
              </button>

              {/* Scrollable Container */}
              <div className="overflow-y-auto w-full flex-grow">
                {/* Hero Product Image */}
                {selectedDishForNutritionalInfo.image ? (
                  <div className="w-full aspect-[4/3] bg-white flex items-center justify-center overflow-hidden">
                    <img 
                      src={selectedDishForNutritionalInfo.image} 
                      alt={selectedDishForNutritionalInfo.title} 
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                ) : (
                  <div className="w-full h-32 bg-amber-100/50 flex items-center justify-center">
                    <Utensils size={40} className="text-amber-900/30" />
                  </div>
                )}

                <div className="p-6 md:p-8 space-y-6">
                  {/* Title & Category */}
                  <div className="space-y-1">
                    <h2 className="text-2xl md:text-3xl font-serif font-black tracking-tight text-black leading-tight">
                      {selectedDishForNutritionalInfo.title}
                    </h2>
                    {(() => {
                      const catTitle = selectedDishForNutritionalInfo.categoryTitle || categories.find(c => c.id === selectedDishForNutritionalInfo.categoryId)?.title;
                      return catTitle ? (
                        <span className="inline-block px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-orange-100 text-orange-950 rounded-lg">
                          {catTitle}
                        </span>
                      ) : null;
                    })()}
                  </div>

                  {/* Pricing Display */}
                  {(!Boolean(selectedComboProduct?.weight || selectedComboProduct?.id?.startsWith('weight-combo-')) && selectedDishForNutritionalInfo.price > 0) && (
                    <div className="p-4 rounded-2xl bg-white/50 border border-white/20">
                      <label className="text-[10px] font-black uppercase text-black/50 block tracking-wider mb-1">
                        PRICE DETAILS
                      </label>
                      <div className="flex items-baseline gap-2">
                        <p className="text-2xl font-serif font-black text-black">
                          {currencySymbol}{selectedDishForNutritionalInfo.price.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Extended Description Section */}
                  {(selectedDishForNutritionalInfo.description || selectedDishForNutritionalInfo.ingredients) && (
                    <div className="space-y-2 text-black">
                      <h3 className="text-xs font-black uppercase tracking-wider text-black/60">Descrição do Produto</h3>
                      {selectedDishForNutritionalInfo.description && (
                        <p className="text-sm leading-relaxed text-black/80 font-medium whitespace-pre-wrap">
                          {selectedDishForNutritionalInfo.description}
                        </p>
                      )}
                      {selectedDishForNutritionalInfo.ingredients && (
                        <p className="text-sm leading-relaxed text-black/80 font-medium whitespace-pre-wrap">
                          {selectedDishForNutritionalInfo.ingredients.toUpperCase().startsWith('INGREDIENTES:') 
                            ? selectedDishForNutritionalInfo.ingredients 
                            : `INGREDIENTES: ${selectedDishForNutritionalInfo.ingredients}`}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Tabela Nutricional */}
                  {hasFilledNutritionalInfo(selectedDishForNutritionalInfo.nutritionalInfo) && (() => {
                    const info = selectedDishForNutritionalInfo.nutritionalInfo!;

                    const hasAnyVd = Boolean(
                      info.caloriesVd || info.carbsVd || info.totalSugarsVd || info.addedSugarsVd ||
                      info.proteinsVd || info.totalFatVd || info.saturatedFatVd || info.transFatVd ||
                      info.fiberVd || info.sodiumVd
                    );
                    
                    return (
                      <div className="space-y-3 pt-4 border-t border-gray-200/40">
                        <h3 className="text-xs font-black uppercase tracking-wider text-black/60 flex items-center gap-1.5">
                          <svg className="w-4 h-4 text-green-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                          </svg>
                          Tabela Nutricional
                        </h3>
                        <div className="border-2 border-black rounded-xl p-3.5 bg-white shadow-sm font-sans max-w-md mx-auto text-black">
                          <p className="text-center font-black text-base uppercase tracking-wider border-b-2 border-black pb-1">
                            Informação Nutricional
                          </p>

                          {(info.servingsPerContainer || info.servingSize) && (
                            <div className="text-[11px] font-semibold border-b border-black py-1.5 space-y-0.5 text-gray-800">
                              {info.servingsPerContainer && (
                                <p>Porções por embalagem: <span className="font-bold text-black">{info.servingsPerContainer}</span></p>
                              )}
                              {info.servingSize && (
                                <p>Porção: <span className="font-bold text-black">{info.servingSize}</span></p>
                              )}
                            </div>
                          )}

                          <div className="text-xs divide-y divide-black/15 mt-1">
                            <div className="flex justify-between items-center py-1 font-black text-[11px] border-b-2 border-black">
                              <span>Item / Nutriente</span>
                              <div className="flex items-center gap-4">
                                <span className="text-right">Qtd.</span>
                                {hasAnyVd && <span className="w-12 text-right">% VD*</span>}
                              </div>
                            </div>

                            {/* Valor Energético */}
                            {info.calories && (
                              <div className="flex justify-between items-center py-1 font-bold">
                                <span>Valor energético (kcal)</span>
                                <div className="flex items-center gap-4">
                                  <span className="text-right">{info.calories} kcal</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.caloriesVd ? `${info.caloriesVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Carboidratos */}
                            {(info.carbohydrates || info.carbs) && (
                              <div className="flex justify-between items-center py-1 font-bold">
                                <span>Carboidratos (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="text-right">{info.carbs || info.carbohydrates} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.carbsVd ? `${info.carbsVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Açúcares Totais */}
                            {info.totalSugars && (
                              <div className="flex justify-between items-center py-1 pl-3 text-gray-800">
                                <span>↳ Açúcares totais (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="font-semibold text-right">{info.totalSugars} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.totalSugarsVd ? `${info.totalSugarsVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Açúcares Adicionados */}
                            {info.addedSugars && (
                              <div className="flex justify-between items-center py-1 pl-3 text-gray-800">
                                <span>↳ Açúcares adicionados (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="font-semibold text-right">{info.addedSugars} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.addedSugarsVd ? `${info.addedSugarsVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Proteínas */}
                            {info.proteins && (
                              <div className="flex justify-between items-center py-1 font-bold">
                                <span>Proteínas (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="text-right">{info.proteins} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.proteinsVd ? `${info.proteinsVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Gorduras Totais */}
                            {info.totalFat && (
                              <div className="flex justify-between items-center py-1 font-bold">
                                <span>Gorduras totais (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="text-right">{info.totalFat} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.totalFatVd ? `${info.totalFatVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Gorduras Saturadas */}
                            {info.saturatedFat && (
                              <div className="flex justify-between items-center py-1 pl-3 text-gray-800">
                                <span>↳ Gorduras saturadas (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="font-semibold text-right">{info.saturatedFat} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.saturatedFatVd ? `${info.saturatedFatVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Gorduras Trans */}
                            {info.transFat && (
                              <div className="flex justify-between items-center py-1 pl-3 text-gray-800">
                                <span>↳ Gorduras trans (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="font-semibold text-right">{info.transFat} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.transFatVd ? `${info.transFatVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Fibras */}
                            {info.fiber && (
                              <div className="flex justify-between items-center py-1 font-bold">
                                <span>Fibra alimentar (g)</span>
                                <div className="flex items-center gap-4">
                                  <span className="text-right">{info.fiber} g</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.fiberVd ? `${info.fiberVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}

                            {/* Sódio */}
                            {info.sodium && (
                              <div className="flex justify-between items-center py-1 font-bold">
                                <span>Sódio (mg)</span>
                                <div className="flex items-center gap-4">
                                  <span className="text-right">{info.sodium} mg</span>
                                  {hasAnyVd && <span className="w-12 text-right font-normal text-gray-700">{info.sodiumVd ? `${info.sodiumVd}%` : '-'}</span>}
                                </div>
                              </div>
                            )}
                          </div>

                          <p className="text-[9px] text-gray-500 mt-2 text-center leading-tight">
                            * Percentual de valores diários (% VD) fornecidos pela porção.
                          </p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Bottom Sticky Action Block */}
              <div className="p-4 pb-6 md:p-6 bg-white/40 border-t border-white/20 flex flex-col gap-4">
                {(() => {
                  const targetQty = selectedComboProduct ? (Number(selectedComboProduct.comboQuantity) || 5) : 5;
                  const currentTotal = getComboSelectionsList(comboSelections).reduce((a, b) => a + b.quantity, 0);
                  const isWeightCombo = Boolean(selectedComboProduct?.weight || selectedComboProduct?.id?.startsWith('weight-combo-'));
                  const canAddMore = isWeightCombo ? (currentTotal < targetQty) : true;
                  const dish = selectedDishForNutritionalInfo;
                  const isFixedOrWeightCombo = isWeightCombo || selectedComboProduct?.comboPricingType === 'fixed' || (selectedComboProduct?.priceType !== 'starting' && selectedComboProduct?.comboPricingType !== 'variable');
                  const hasSizes = !isFixedOrWeightCombo && Boolean(dish.hasSizes && dish.sizes && dish.sizes.length > 0);

                  return (
                    <>
                      {/* Quantity / Sizes row */}
                      {hasSizes ? (
                        <div className="bg-white/70 p-3 rounded-xl border border-gray-200 space-y-2">
                          <span className="text-xs font-bold text-black uppercase tracking-wider block">
                            Adicionar ao Combo por Tamanho
                          </span>
                          <div className="space-y-1.5 max-h-40 overflow-y-auto">
                            {dish.sizes!.map((sizeOption, sIdx) => {
                              const key = getComboItemKey(dish.id, sizeOption);
                              const sizeQty = comboSelections[key]?.quantity || 0;
                              const hasStock = Boolean(sizeOption.trackStock) && typeof sizeOption.stock === 'number';
                              const isStockOut = hasStock && (sizeOption.stock ?? 0) <= 0;
                              const stockLimitReached = hasStock && sizeQty >= (sizeOption.stock ?? 0);

                              return (
                                <div 
                                  key={sizeOption.id || sIdx}
                                  className="flex items-center justify-between p-2 rounded-lg bg-white border border-gray-100 text-xs"
                                >
                                  <div>
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-bold text-gray-900">{sizeOption.name}</span>
                                      {hasStock && (
                                        <span className={cn(
                                          "text-[9px] font-bold px-1.5 py-0.2 rounded-full",
                                          isStockOut ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800"
                                        )}>
                                          {isStockOut ? 'Esgotado' : `${sizeOption.stock} pronta entrega`}
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[11px] font-bold text-gray-600">
                                      {currencySymbol}{sizeOption.price.toFixed(2)}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={sizeQty === 0}
                                      onClick={() => updateComboItemQuantity(dish, sizeOption, -1)}
                                      className={cn(
                                        "w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-black font-bold cursor-pointer",
                                        sizeQty === 0 && "opacity-30 cursor-not-allowed"
                                      )}
                                    >
                                      <Minus size={12} />
                                    </button>
                                    <span className="text-xs font-black min-w-[16px] text-center text-black">
                                      {sizeQty}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={!canAddMore || isStockOut || stockLimitReached}
                                      onClick={() => updateComboItemQuantity(dish, sizeOption, 1)}
                                      className={cn(
                                        "w-7 h-7 rounded-full flex items-center justify-center text-white shadow-xs font-bold cursor-pointer",
                                        (!canAddMore || isStockOut || stockLimitReached) ? "opacity-30 cursor-not-allowed bg-gray-400" : ""
                                      )}
                                      style={{ backgroundColor: (canAddMore && !isStockOut && !stockLimitReached) ? (settings.primaryColor || '#865d39') : undefined }}
                                    >
                                      <Plus size={12} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between bg-white/50 p-3 rounded-xl border border-white/10">
                          <div>
                            <span className="text-xs font-bold text-black uppercase tracking-wider block">
                              Quantidade no Combo
                            </span>
                            {!isFixedOrWeightCombo && (
                              <span className="text-xs font-bold text-gray-600">
                                {currencySymbol}{(dish.price > 0 ? dish.price : (dish.oldPrice || 0)).toFixed(2)}
                              </span>
                            )}
                            {!isFixedOrWeightCombo && Boolean(dish.trackStock) && typeof dish.stock === 'number' && (
                              <span className={cn(
                                "text-[9px] font-bold px-1.5 py-0.5 rounded-full ml-2",
                                dish.stock <= 0 ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800"
                              )}>
                                {dish.stock <= 0 ? 'Esgotado' : `${dish.stock} pronta entrega`}
                              </span>
                            )}
                          </div>
                          {(() => {
                            const key = getComboItemKey(dish.id, undefined);
                            const currentDishQty = comboSelections[key]?.quantity || 0;
                            const isStockOut = !isFixedOrWeightCombo && Boolean(dish.trackStock) && typeof dish.stock === 'number' && dish.stock <= 0;
                            const stockLimitReached = !isFixedOrWeightCombo && Boolean(dish.trackStock) && typeof dish.stock === 'number' && currentDishQty >= dish.stock;

                            return (
                              <div className="flex items-center gap-2.5">
                                <button
                                  type="button"
                                  disabled={currentDishQty === 0}
                                  onClick={() => updateComboItemQuantity(dish, undefined, -1)}
                                  className={cn(
                                    "w-8 h-8 rounded-full bg-white hover:bg-gray-50 flex items-center justify-center text-black shadow-sm cursor-pointer active:scale-95 transition-all text-sm font-bold border border-gray-200",
                                    currentDishQty === 0 && "opacity-30 cursor-not-allowed"
                                  )}
                                >
                                  <Minus size={14} />
                                </button>
                                <span className="text-sm font-black min-w-[20px] text-center text-black">
                                  {currentDishQty}
                                </span>
                                <button
                                  type="button"
                                  disabled={!canAddMore || isStockOut || stockLimitReached}
                                  onClick={() => updateComboItemQuantity(dish, undefined, 1)}
                                  className={cn(
                                    "w-8 h-8 rounded-full flex items-center justify-center text-white shadow-md cursor-pointer active:scale-95 transition-all text-sm font-bold",
                                    (!canAddMore || isStockOut || stockLimitReached) ? "opacity-30 cursor-not-allowed bg-gray-400" : ""
                                  )}
                                  style={{ backgroundColor: (canAddMore && !isStockOut && !stockLimitReached) ? (settings.primaryColor || '#865d39') : undefined }}
                                >
                                  <Plus size={14} />
                                </button>
                              </div>
                            );
                          })()}
                        </div>
                      )}

                      {/* Action buttons */}
                      <div className="flex gap-3 items-center">
                        <button
                          type="button"
                          onClick={() => setSelectedDishForNutritionalInfo(null)}
                          className="px-5 py-3 rounded-xl border border-black/10 bg-white hover:bg-gray-50 text-black font-serif font-bold text-xs cursor-pointer transition-all border-0 focus:outline-none whitespace-nowrap"
                        >
                          Fechar
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedDishForNutritionalInfo(null)}
                          className="flex-grow py-3 px-5 rounded-xl font-serif font-bold text-xs shadow-md hover:brightness-110 active:scale-95 transition-all text-center border-0 focus:outline-none cursor-pointer flex justify-center items-center gap-1.5 whitespace-nowrap"
                          style={{ 
                            backgroundColor: settings.primaryColor || '#865d39', 
                            color: getContrastText(settings.primaryColor || '#865d39') 
                          }}
                        >
                          Confirmar e Voltar ao Combo
                        </button>
                      </div>
                    </>
                  );
                })()}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isCustomModalOpen && selectedProductForCustom && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCustomModalOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-lg bg-[#ece6db] rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] force-dark-headings"
            >
              <div className="p-6 border-b border-gray-200 flex items-center justify-between bg-white/30">
                <h2 className="text-2xl font-serif font-bold text-black" style={{ color: '#000000' }}>
                  {selectedProductForCustom.isCustomSandwich ? selectedProductForCustom.title : t.customCakeTitle}
                </h2>
                <button 
                  onClick={() => setIsCustomModalOpen(false)} 
                  className="p-2 hover:bg-white/50 rounded-full transition-colors"
                  style={{ color: '#000000' }}
                >
                  <X size={24} />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto space-y-8 custom-scrollbar">
                {selectedProductForCustom.isCustomSandwich ? (
                  <>
                    {/* Sizes Selection for Custom Sandwich */}
                    {selectedProductForCustom.sizes && selectedProductForCustom.sizes.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold uppercase tracking-wider text-black">
                          {settings.language === 'en' ? 'Select Option' : 'Selecione a Opção de Estado'}
                        </h3>
                        <div className="grid grid-cols-1 gap-2.5">
                          {selectedProductForCustom.sizes.map((s) => {
                            const isSelected = selectedSize?.id === s.id;
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => {
                                  setSelectedSize(s);
                                  setSelectedSandwichFillings([]);
                                }}
                                className={cn(
                                  "p-4 rounded-2xl border-2 transition-all flex justify-between items-center w-full text-left font-bold",
                                  isSelected 
                                    ? "shadow-md scale-[1.01]" 
                                    : "bg-white border-gray-200/50 hover:border-gray-300 text-black"
                                )}
                                style={{ 
                                  backgroundColor: isSelected ? (settings.primaryColor || '#865d39') : '#ffffff',
                                  color: isSelected ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                  borderColor: settings.primaryColor || '#865d39'
                                }}
                              >
                                <div className="flex flex-col">
                                  <span className="text-sm font-bold">{s.name}</span>
                                  {s.price && s.price > 0 && (
                                    <span className="text-xs opacity-80 font-semibold mt-0.5">
                                      {currencySymbol}{s.price.toFixed(2)}
                                    </span>
                                  )}
                                  {Boolean(s.trackStock) && typeof s.stock === 'number' && (
                                    <span className={cn(
                                      "text-[10px] font-black px-2 py-0.5 rounded-full border mt-1 w-fit",
                                      s.stock <= 0 
                                        ? "bg-red-50 text-red-700 border-red-200" 
                                        : "bg-emerald-50 text-emerald-800 border-emerald-200"
                                    )}>
                                      {s.stock <= 0 ? 'Esgotado' : `${s.stock} pronta entrega`}
                                    </span>
                                  )}
                                </div>
                                {isSelected && (
                                  <div className="w-5 h-5 rounded-full flex items-center justify-center" style={{ backgroundColor: getContrastText(settings.primaryColor || '#865d39'), color: settings.primaryColor || '#865d39' }}>
                                    <Check size={12} />
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Fillings Selection for Custom Sandwich */}
                    {selectedProductForCustom.customFillings && (() => {
                      const fillingsList = selectedProductForCustom.customFillings
                        .split(',')
                        .map(f => f.trim())
                        .filter(Boolean);
                      if (fillingsList.length === 0) return null;
                      return (
                        <div className="space-y-4 pt-4 border-t border-gray-200/30">
                          <h3 className="text-sm font-bold uppercase tracking-wider text-black">
                            {settings.language === 'en' ? 'Select Quantities per Option' : 'Selecione as Quantidades por Opção'}
                          </h3>
                          <div className="grid grid-cols-1 gap-2.5">
                            {fillingsList.map((fillingOpt, idx) => {
                              const qty = sandwichFillingQuantities[fillingOpt] || 0;
                              return (
                                <div
                                  key={idx}
                                  className="p-3.5 rounded-2xl border transition-all flex items-center justify-between font-bold text-sm bg-white/70 border-white/25 shadow-sm"
                                >
                                  <span className="text-sm font-bold text-black">{fillingOpt}</span>
                                  
                                  <div className="flex items-center gap-3">
                                    <button
                                      type="button"
                                      disabled={qty === 0}
                                      onClick={() => {
                                        setSandwichFillingQuantities(prev => ({
                                          ...prev,
                                          [fillingOpt]: Math.max(0, qty - 1)
                                        }));
                                      }}
                                      className={cn(
                                        "w-8 h-8 rounded-full bg-white flex items-center justify-center text-black border border-gray-200 shadow-sm cursor-pointer active:scale-95 transition-all text-sm font-bold",
                                        qty === 0 ? "opacity-30 cursor-not-allowed" : "hover:bg-gray-50"
                                      )}
                                    >
                                      <Minus size={14} />
                                    </button>
                                    <span className="text-sm font-black min-w-[20px] text-center text-black">{qty}</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSandwichFillingQuantities(prev => ({
                                          ...prev,
                                          [fillingOpt]: qty + 1
                                        }));
                                      }}
                                      className="w-8 h-8 rounded-full flex items-center justify-center text-white shadow-md cursor-pointer active:scale-95 transition-all text-sm font-bold"
                                      style={{ backgroundColor: settings.primaryColor || '#865d39' }}
                                    >
                                      <Plus size={14} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </>
                ) : selectedProductForCustom.isCustomCake ? (
                  <>
                    {/* Size Selection */}
                    {cakeSizesList.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-serif font-black uppercase tracking-widest text-black/80">Size / Slices / Weight</h3>
                        <div className="grid grid-cols-1 gap-2.5">
                          {cakeSizesList.map((sizeOpt, idx) => {
                            const isSelected = selectedCakeSize === sizeOpt;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setSelectedCakeSize(sizeOpt)}
                                className={cn(
                                  "p-4 rounded-2xl border-2 transition-all flex justify-between items-center w-full text-left font-bold",
                                  isSelected 
                                    ? "shadow-md scale-[1.01]" 
                                    : "bg-white border-gray-200/50 hover:border-gray-300 text-black"
                                )}
                                style={{ 
                                  backgroundColor: isSelected ? (settings.primaryColor || '#865d39') : '#ffffff',
                                  color: isSelected ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                  borderColor: settings.primaryColor || '#865d39'
                                }}
                              >
                                <span className="font-bold text-sm">
                                  {sizeOpt}
                                </span>
                                {isSelected && (
                                  <div className="w-5 h-5 rounded-full flex items-center justify-center" style={{ backgroundColor: getContrastText(settings.primaryColor || '#865d39'), color: settings.primaryColor || '#865d39' }}>
                                    <Check size={12} />
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Dough Selection */}
                    {cakeDoughsList.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-serif font-black uppercase tracking-widest text-black/80">Dough Selection</h3>
                        <div className="grid grid-cols-2 gap-2.5">
                          {cakeDoughsList.map((doughOpt, idx) => {
                            const isSelected = selectedDough === doughOpt;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setSelectedDough(doughOpt)}
                                className={cn(
                                  "p-3 rounded-2xl border-2 transition-all text-center text-sm font-bold w-full",
                                  isSelected 
                                    ? "shadow-md" 
                                    : "bg-white border-gray-200/50 hover:border-gray-300 text-black"
                                )}
                                style={{ 
                                  backgroundColor: isSelected ? (settings.primaryColor || '#865d39') : '#ffffff',
                                  color: isSelected ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                  borderColor: settings.primaryColor || '#865d39'
                                }}
                              >
                                {doughOpt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Fillings Selection */}
                    {cakeFillingsList.length > 0 && (
                      <div className="space-y-4">
                        <div className="flex justify-between items-baseline">
                          <h3 className="text-sm font-serif font-black uppercase tracking-widest text-black/80">Filling Options</h3>
                          <span className="text-xs text-gray-500 font-bold">Choose up to {settings.cakeFillingsMax || 2}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {cakeFillingsList.map((fillingOpt, idx) => {
                            const isSelected = selectedFillings.includes(fillingOpt);
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  if (isSelected) {
                                    setSelectedFillings(selectedFillings.filter(f => f !== fillingOpt));
                                  } else {
                                    const maxFillings = settings.cakeFillingsMax || 2;
                                    if (selectedFillings.length >= maxFillings) {
                                      toast.error(`You can choose a maximum of ${maxFillings} fillings!`);
                                      return;
                                    }
                                    setSelectedFillings([...selectedFillings, fillingOpt]);
                                  }
                                }}
                                className={cn(
                                  "p-3 rounded-2xl border-2 transition-all flex items-center justify-between font-bold text-sm",
                                  isSelected 
                                    ? "shadow-md" 
                                    : "bg-white border-gray-200/50 hover:border-gray-300 text-black"
                                )}
                                style={{ 
                                  backgroundColor: isSelected ? (settings.primaryColor || '#865d39') : '#ffffff',
                                  color: isSelected ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                  borderColor: settings.primaryColor || '#865d39'
                                }}
                              >
                                <span>{fillingOpt}</span>
                                <div className={cn(
                                  "w-4 h-4 rounded-md border flex items-center justify-center",
                                  isSelected ? "border-transparent" : "border-gray-300 bg-white"
                                )}
                                style={{ 
                                  backgroundColor: isSelected ? getContrastText(settings.primaryColor || '#865d39') : 'transparent',
                                  color: isSelected ? (settings.primaryColor || '#865d39') : 'transparent'
                                }}
                                >
                                  {isSelected && <Check size={10} />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Toppings Selection */}
                    {cakeToppingsList.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-serif font-black uppercase tracking-widest text-black/80">Topping Selection</h3>
                        <div className="grid grid-cols-2 gap-2.5">
                          {cakeToppingsList.map((toppingOpt, idx) => {
                            const isSelected = selectedTopping === toppingOpt;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setSelectedTopping(toppingOpt)}
                                className={cn(
                                  "p-3 rounded-2xl border-2 transition-all text-center text-sm font-bold w-full",
                                  isSelected 
                                    ? "shadow-md" 
                                    : "bg-white border-gray-200/50 hover:border-gray-300 text-black"
                                )}
                                style={{ 
                                  backgroundColor: isSelected ? (settings.primaryColor || '#865d39') : '#ffffff',
                                  color: isSelected ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                  borderColor: settings.primaryColor || '#865d39'
                                }}
                              >
                                {toppingOpt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Topper Selection */}
                    {cakeToppersList.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-serif font-black uppercase tracking-widest text-black/80">Cake Topper</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {cakeToppersList.map((topperOpt, idx) => {
                            const isSelected = selectedTopper === topperOpt;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setSelectedTopper(topperOpt)}
                                className={cn(
                                  "p-3 rounded-2xl border-2 transition-all text-center text-sm font-bold w-full",
                                  isSelected 
                                    ? "shadow-md" 
                                    : "bg-white border-gray-200/50 hover:border-gray-300 text-black"
                                )}
                                style={{ 
                                  backgroundColor: isSelected ? (settings.primaryColor || '#865d39') : '#ffffff',
                                  color: isSelected ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                  borderColor: settings.primaryColor || '#865d39'
                                }}
                              >
                                {topperOpt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Gallery Style Selection */}
                    {selectedProductForCustom.cakeGalleryId && (
                      (() => {
                        const associatedGallery = galleries.find(g => g.id === selectedProductForCustom.cakeGalleryId);
                        const validImages = associatedGallery?.images?.filter(img => img && img.trim() !== '') || [];
                        if (validImages.length === 0) return null;
                        
                        const noStyleText = selectedStyleNumber === null ? 'Selecionado: Base Tradicional (Sem Referência)' : 'Selecionar: Base Tradicional (Sem Referência)';

                        return (
                          <div className="space-y-4 pt-2">
                            <h3 className="text-sm font-serif font-black uppercase tracking-widest text-black/80">Estilo do Bolo / Referência Visual</h3>
                            <p className="text-[11px] font-semibold text-gray-500 -mt-1 leading-normal">
                              Selecione uma das fotos abaixo como modelo ou referência visual para o seu bolo personalizado. O número da foto correspondente será incluído no seu pedido!
                            </p>

                            {/* Separate "No Style Reference" Button styled like Add to Cart */}
                            <div className="w-full">
                              <button
                                type="button"
                                onClick={() => setSelectedStyleNumber(null)}
                                className={cn(
                                  "w-full py-3.5 rounded-2xl font-bold text-xs sm:text-sm shadow-sm transition-transform active:scale-[0.99] flex items-center justify-center gap-2 border-2 cursor-pointer uppercase tracking-wider",
                                  selectedStyleNumber === null
                                    ? "shadow-md text-white border-transparent"
                                    : "bg-white border-gray-200/50 hover:border-gray-300 text-black"
                                )}
                                style={{
                                  backgroundColor: selectedStyleNumber === null ? (settings.primaryColor || '#865d39') : '#ffffff',
                                  color: selectedStyleNumber === null ? getContrastText(settings.primaryColor || '#865d39') : '#000000',
                                  borderColor: settings.primaryColor || '#865d39'
                                }}
                              >
                                {selectedStyleNumber === null ? <Check size={16} /> : <X size={15} />}
                                <span>{noStyleText}</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">

                              {associatedGallery?.images?.map((img, idx) => {
                                if (!img || img.trim() === '') return null;
                                const isSelected = selectedStyleNumber === (idx + 1);
                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => setSelectedStyleNumber(idx + 1)}
                                    className={cn(
                                      "relative aspect-square rounded-2xl overflow-hidden border-2 transition-all bg-white group p-0 text-left cursor-pointer shadow-sm hover:shadow",
                                      isSelected
                                        ? "scale-[1.01]"
                                        : "border-gray-200/50 hover:border-gray-300"
                                    )}
                                    style={{ borderColor: isSelected ? (settings.primaryColor || '#865d39') : 'transparent' }}
                                  >
                                    <img
                                      src={img}
                                      alt={`Style ${idx + 1}`}
                                      className="w-full h-full object-cover select-none"
                                      referrerPolicy="no-referrer"
                                    />
                                    {/* Number Badge */}
                                    <div className="absolute top-2 left-2 bg-black/75 backdrop-blur-sm text-white text-[10px] font-black tracking-widest uppercase px-2 py-0.5 rounded-full z-10">
                                      Photo {idx + 1}
                                    </div>
                                    
                                    {/* Select Highlight Overlay */}
                                    <div className={cn(
                                      "absolute inset-0 transition-opacity flex items-center justify-center p-2 text-center",
                                      isSelected 
                                        ? "bg-black/35 opacity-100" 
                                        : "bg-black/0 opacity-0 group-hover:bg-black/10 group-hover:opacity-100"
                                    )}>
                                      {isSelected ? (
                                        <div className="w-8 h-8 rounded-full flex items-center justify-center shadow-lg" style={{ backgroundColor: settings.primaryColor || '#865d39', color: getContrastText(settings.primaryColor || '#865d39') }}>
                                          <Check size={18} />
                                        </div>
                                      ) : (
                                        <span className="text-[9px] font-bold text-white uppercase tracking-widest bg-black/40 px-2 py-1 rounded-full">Select</span>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()
                    )}
                  </>
                ) : (
                  <>
                    {/* Size Selection */}
                    {selectedProductForCustom.sizes && selectedProductForCustom.sizes.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold uppercase tracking-wider text-black">
                          {settings.language === 'en' ? 'Select Size / Portion' : 'Selecione o Tamanho / Porção'}
                        </h3>
                        <div className="space-y-2">
                          {selectedProductForCustom.sizes.map((s) => {
                            const cartItem = cart.find(item => item.productId === selectedProductForCustom.id && item.selectedSize?.id === s.id && !item.mealOptions);
                            const qty = cartItem ? cartItem.quantity : 0;
                            return (
                              <div
                                key={s.id}
                                className="flex justify-between items-center p-3.5 bg-white border border-gray-200 rounded-2xl font-bold text-black text-xs shadow-sm"
                              >
                                <div className="flex flex-col">
                                  <span className="text-sm font-bold text-black">{s.name}</span>
                                  {s.price && s.price > 0 && (
                                    <span className="text-xs text-gray-500 font-extrabold mt-0.5">
                                      {currencySymbol}{s.price.toFixed(2)}
                                    </span>
                                  )}
                                  {Boolean(s.trackStock) && typeof s.stock === 'number' && (
                                    <span className={cn(
                                      "text-[10px] font-black px-2 py-0.5 rounded-full border mt-1 w-fit",
                                      s.stock <= 0 
                                        ? "bg-red-50 text-red-700 border-red-200" 
                                        : "bg-emerald-50 text-emerald-800 border-emerald-200"
                                    )}>
                                      {s.stock <= 0 ? 'Esgotado' : `${s.stock} pronta entrega`}
                                    </span>
                                  )}
                                </div>
                                
                                <div className="flex items-center gap-2">
                                  {Boolean(s.trackStock) && typeof s.stock === 'number' && s.stock <= 0 ? (
                                    <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-gray-100 text-gray-400 border border-gray-200 select-none">
                                      Esgotado
                                    </span>
                                  ) : qty > 0 ? (
                                    <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-full border border-gray-200">
                                      <button
                                        type="button"
                                        onClick={() => decrementSizeQty(selectedProductForCustom, s)}
                                        className="w-8 h-8 rounded-full bg-white hover:bg-gray-50 flex items-center justify-center text-black shadow-sm cursor-pointer active:scale-95 transition-all"
                                      >
                                        <Minus size={14} />
                                      </button>
                                      <span className="text-sm font-black min-w-[20px] text-center text-black">{qty}</span>
                                      <button
                                        type="button"
                                        disabled={typeof s.stock === 'number' && qty >= s.stock}
                                        onClick={() => incrementSizeQty(selectedProductForCustom, s)}
                                        className={cn(
                                          "w-8 h-8 rounded-full flex items-center justify-center text-white shadow-md cursor-pointer active:scale-95 transition-all",
                                          typeof s.stock === 'number' && qty >= s.stock ? "opacity-50 cursor-not-allowed" : ""
                                        )}
                                        style={{ backgroundColor: settings.primaryColor || '#865d39' }}
                                      >
                                        <Plus size={14} />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => incrementSizeQty(selectedProductForCustom, s)}
                                      className="px-4 py-2 rounded-full font-bold text-xs tracking-wider uppercase shadow-md hover:scale-105 active:scale-95 cursor-pointer transition-all flex items-center gap-1"
                                      style={{ backgroundColor: settings.primaryColor || '#865d39', color: getContrastText(settings.primaryColor || '#865d39') }}
                                    >
                                      <Plus size={12} />
                                      <span>{settings.language === 'en' ? 'Add' : 'Adicionar'}</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Ingredient Exclusions */}
                    {selectedProductForCustom.isMeal && selectedProductForCustom.ingredients && (() => {
                      const ingredientsList = selectedProductForCustom.ingredients
                        .split(',')
                        .map(i => i.trim())
                        .filter(Boolean);
                      if (ingredientsList.length === 0) return null;
                      return (
                        <div className="space-y-4">
                          <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: '#000000' }}>{t.excludeIngredients}</h3>
                          <div className="flex flex-wrap gap-2">
                            {ingredientsList.map((ingredient, idx) => {
                              const isSelected = mealSelections.removals.includes(ingredient);
                              return (
                                <button 
                                  key={idx}
                                  onClick={() => {
                                    if (isSelected) {
                                      setMealSelections({
                                        ...mealSelections,
                                        removals: mealSelections.removals.filter(r => r !== ingredient)
                                      });
                                    } else {
                                      setMealSelections({
                                        ...mealSelections,
                                        removals: [...mealSelections.removals, ingredient]
                                      });
                                    }
                                  }}
                                  className={cn(
                                    "px-4 py-2 rounded-full border-2 font-bold transition-all text-sm",
                                    isSelected 
                                      ? "bg-red-500 border-red-500 text-white shadow-md" 
                                      : "bg-white/50 border-transparent text-black"
                                  )}
                                >
                                  {ingredient}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Sides & Swaps Selection */}
                    {selectedProductForCustom.isMeal && selectedProductForCustom.allowedSides && selectedProductForCustom.allowedSides.length > 0 && (
                      (() => {
                        const allowedSidesList = (selectedProductForCustom.allowedSides || [])
                          .map(id => sides.find(s => s.id === id))
                          .filter(Boolean) as Side[];
                        
                        const regularSides = allowedSidesList.filter(s => s.type !== 'swap');
                        const swapSides = allowedSidesList.filter(s => s.type === 'swap');

                        if (regularSides.length === 0 && swapSides.length === 0) return null;

                        const renderSideItem = (side: Side) => {
                          const qty = sideQuantities[side.id] || 0;
                          return (
                            <div 
                              key={side.id}
                              className={cn(
                                "p-4 rounded-xl border-2 font-bold transition-all flex flex-col gap-3",
                                qty > 0 
                                  ? "bg-white border-blue-500 shadow-md" 
                                  : "bg-white/50 border-transparent text-black"
                              )}
                            >
                              <div className="flex justify-between items-center">
                                <span className={qty > 0 ? "text-blue-600" : "text-black"}>{side.name}</span>
                                <span className="text-xs opacity-60 text-black">
                                  {side.price > 0 ? `+ ${currencySymbol}${(side.price * (qty > 0 ? qty : 1)).toFixed(2)}` : 'Free'}
                                </span>
                              </div>
                              <div className="flex items-center justify-end gap-4">
                                <button 
                                  onClick={() => setSideQuantities(prev => ({ ...prev, [side.id]: Math.max(0, (prev[side.id] || 0) - 1) }))}
                                  className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-black active:scale-95 transition-transform cursor-pointer"
                                >
                                  <Minus size={16} />
                                </button>
                                <span className="w-4 text-center text-black">{qty}</span>
                                <button 
                                  onClick={() => setSideQuantities(prev => ({ ...prev, [side.id]: (prev[side.id] || 0) + 1 }))}
                                  className="w-8 h-8 rounded-full flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                                  style={{ backgroundColor: settings.primaryColor || '#865d39', color: getContrastText(settings.primaryColor || '#865d39') }}
                                >
                                  <Plus size={16} />
                                </button>
                              </div>
                            </div>
                          );
                        };

                        return (
                          <div className="space-y-6">
                            {regularSides.length > 0 && (
                              <div className="space-y-4">
                                <h3 className="text-sm font-bold uppercase tracking-wider text-black">{t.chooseSides}</h3>
                                <div className="grid grid-cols-1 gap-2">
                                  {regularSides.map(renderSideItem)}
                                </div>
                              </div>
                            )}
                            {swapSides.length > 0 && (
                              <div className="space-y-4">
                                <h3 className="text-sm font-bold uppercase tracking-wider text-amber-800">
                                  Opções de Troca
                                </h3>
                                <div className="grid grid-cols-1 gap-2">
                                  {swapSides.map(renderSideItem)}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()
                    )}
                  </>
                )}
              </div>

              <div className="p-6 pb-8 sm:pb-6 bg-white/30 border-t border-gray-200">
                {selectedProductForCustom && !selectedProductForCustom.isCustomSandwich && (!selectedProductForCustom.sizes || selectedProductForCustom.sizes.length === 0) && (
                  <div id="custom-modal-qty-container" className="flex items-center justify-between mb-4 bg-white/50 p-3.5 rounded-2xl border border-gray-200/50">
                    <span id="custom-modal-qty-label" className="text-sm font-bold text-black uppercase tracking-wider">
                      Quantidade
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        id="custom-modal-qty-dec-btn"
                        type="button"
                        onClick={() => setCustomItemQuantity(prev => Math.max(1, prev - 1))}
                        className="w-10 h-10 rounded-full bg-white hover:bg-gray-50 flex items-center justify-center text-black border border-gray-200 shadow-sm cursor-pointer active:scale-95 transition-all text-lg font-bold"
                      >
                        <Minus size={16} />
                      </button>
                      <span id="custom-modal-qty-value" className="text-base font-black min-w-[28px] text-center text-black">{customItemQuantity}</span>
                      <button
                        id="custom-modal-qty-inc-btn"
                        type="button"
                        onClick={() => setCustomItemQuantity(prev => prev + 1)}
                        className="w-10 h-10 rounded-full flex items-center justify-center text-white shadow-md cursor-pointer active:scale-95 transition-all text-lg font-bold"
                        style={{ backgroundColor: settings.primaryColor || '#865d39' }}
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  </div>
                )}

                {(() => {
                  const isCakeIncomplete = selectedProductForCustom?.isCustomCake && (
                    (cakeSizesList.length > 0 && !selectedCakeSize) ||
                    (cakeDoughsList.length > 0 && !selectedDough) ||
                    (cakeFillingsList.length > 0 && selectedFillings.length === 0) ||
                    (cakeToppingsList.length > 0 && !selectedTopping) ||
                    (cakeToppersList.length > 0 && !selectedTopper)
                  );
                  const isSandwichIncomplete = selectedProductForCustom?.isCustomSandwich && (
                    (Object.values(sandwichFillingQuantities) as number[]).reduce((sum, q) => sum + q, 0) === 0
                  );
                  const isIncomplete = !!isCakeIncomplete || !!isSandwichIncomplete;

                  const totalQty = selectedProductForCustom?.isCustomSandwich
                    ? (Object.values(sandwichFillingQuantities) as number[]).reduce((sum, q) => sum + q, 0)
                    : customItemQuantity;

                  return (
                    <button 
                      onClick={addMealToCart}
                      disabled={isIncomplete}
                      className={`w-full py-4 rounded-2xl font-bold text-lg shadow-xl transition-all flex items-center justify-center gap-2 ${isIncomplete ? 'opacity-50 cursor-not-allowed active:scale-100' : 'active:scale-95 cursor-pointer hover:brightness-110'}`}
                      style={{ backgroundColor: settings.primaryColor || '#865d39', color: getContrastText(settings.primaryColor || '#865d39') }}
                    >
                      {isIncomplete ? (
                        <span>{isSandwichIncomplete ? 'Selecione a opção de estado da marmita' : 'Selecione todos os itens primeiro'}</span>
                      ) : (
                        <>
                          <span>{t.addToCart}</span>
                          <span className="text-sm opacity-80 font-normal">
                            ({currencySymbol}{(
                              ((selectedProductForCustom.sizes && selectedProductForCustom.sizes.length > 0 && selectedSize ? selectedSize.price : (selectedProductForCustom.price > 0 ? selectedProductForCustom.price : (selectedProductForCustom.oldPrice || 0))) + 
                              Object.entries(sideQuantities).reduce((sum, [id, qty]) => {
                                const side = sides.find(s => s.id === id);
                                return sum + (side ? side.price * (qty as number) : 0);
                              }, 0)) * totalQty
                            ).toFixed(2)})
                          </span>
                        </>
                      )}
                    </button>
                  );
                })()}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {renderDetoxModal()}
      {renderCustomDietModal()}
    </div>
  );

  function renderCustomDietModal() {
    return (
      <AnimatePresence>
        {isCustomDietModalOpen && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCustomDietModalOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] text-black border border-white/20"
            >
              {/* Header */}
              <div 
                className="p-5 sm:p-6 text-white flex items-center justify-between"
                style={{ backgroundColor: settings.primaryColor || '#865d39' }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white font-bold">
                    <Sparkles size={18} />
                  </div>
                  <div>
                    <h2 
                      className="text-base sm:text-lg font-bold uppercase tracking-wider leading-tight !text-white"
                      style={{ color: '#ffffff' }}
                    >
                      DIETA PERSONALIZADA
                    </h2>
                    <p className="text-[11px] text-white/90 font-medium">Cardápio sob medida conforme suas necessidades</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setIsCustomDietModalOpen(false)} 
                  className="p-1.5 bg-white/20 hover:bg-white/30 rounded-full transition-all text-white cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              
              {/* Content */}
              <div className="p-6 sm:p-7 space-y-6 text-sm">
                <div className="bg-amber-50/80 p-5 rounded-2xl border border-amber-200/80 text-center">
                  <p className="text-sm sm:text-base text-amber-950 font-bold leading-relaxed">
                    Você tem uma dieta prescrita pelo seu nutricionista ou médico?
                  </p>
                </div>

                {/* WhatsApp Action */}
                <div>
                  <a
                    href={`https://wa.me/${getCleanWhatsAppPhone(settings.whatsappNumber || '')}?text=${encodeURIComponent('Olá LARI´cas, estou navegando no app, quero fazer um pedido mas tenho dieta personalizada, você pode me ajudar?')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setIsCustomDietModalOpen(false)}
                    className="flex items-center justify-center gap-2 w-full py-4 px-5 bg-green-600 hover:bg-green-700 text-white rounded-2xl font-bold font-sans text-xs sm:text-sm tracking-wider uppercase shadow-md transition-all active:scale-95 cursor-pointer border-0 text-center"
                  >
                    <MessageCircle size={18} />
                    <span>Enviar minha dieta</span>
                  </a>
                </div>
              </div>

              {/* Footer */}
              <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsCustomDietModalOpen(false)}
                  className="px-6 py-2 rounded-xl font-bold text-xs uppercase tracking-wider text-gray-600 hover:bg-gray-200 cursor-pointer transition-all"
                >
                  Fechar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    );
  }

  function renderDetoxModal() {
    return (
      <AnimatePresence>
        {isDetoxModalOpen && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDetoxModalOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] text-black border border-white/20"
            >
              {/* Header with requested color #4b6757 */}
              <div 
                className="p-5 sm:p-6 text-white flex items-center justify-between"
                style={{ backgroundColor: '#4b6757' }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white font-bold">
                    <Leaf size={18} />
                  </div>
                  <div>
                    <h2 
                      className="text-base sm:text-lg font-bold uppercase tracking-wider leading-tight !text-white"
                      style={{ color: '#ffffff' }}
                    >
                      INSTRUÇÕES KIT DETOX
                    </h2>
                    <p className="text-[11px] text-white/90 font-medium">Guia completo para o seu protocolo detox</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setIsDetoxModalOpen(false)} 
                  className="p-1.5 bg-white/20 hover:bg-white/30 rounded-full transition-all text-white cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              
              {/* Content with exact points from Images 2 & 3 */}
              <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-sm">
                
                {/* 1. Orientação de armazenamento */}
                <div className="bg-[#4b6757]/5 p-4 rounded-2xl border border-[#4b6757]/15 space-y-1.5">
                  <div className="flex items-center gap-2 font-extrabold text-[#4b6757] text-xs uppercase tracking-wider">
                    <Snowflake size={15} />
                    <span>1. Orientação de Armazenamento:</span>
                  </div>
                  <p className="text-xs text-gray-700 leading-relaxed font-medium">
                    Manter todos os produtos no freezer a <strong>-18° ou menos</strong>.<br />
                    Retirar apenas o que for consumir no dia.
                  </p>
                </div>

                {/* 2. Orientação de consumo diário */}
                <div className="bg-emerald-500/5 p-4 rounded-2xl border border-emerald-500/20 space-y-2.5">
                  <div className="flex items-center gap-2 font-extrabold text-emerald-800 text-xs uppercase tracking-wider">
                    <Clock size={15} className="text-emerald-700" />
                    <span>2. Orientação de Consumo Diário:</span>
                  </div>
                  <div className="space-y-1.5 text-xs text-gray-800 font-medium pl-1">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#4b6757]" />
                      <span><strong>Desjejum:</strong> Suco verde detox</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-rose-500" />
                      <span><strong>Lanche da manhã:</strong> Suco vermelho detox</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#f09249]" />
                      <span><strong>Almoço:</strong> 1 refeição</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      <span><strong>Lanche da tarde:</strong> Suco amarelo detox</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-teal-600" />
                      <span><strong>Jantar:</strong> 1 sopa/creme</span>
                    </div>
                  </div>
                </div>

                {/* 3. Orientação de preparo dos sucos detox */}
                <div className="bg-amber-500/5 p-4 rounded-2xl border border-amber-500/20 space-y-1.5">
                  <div className="flex items-center gap-2 font-extrabold text-amber-800 text-xs uppercase tracking-wider">
                    <Sparkles size={15} className="text-amber-600" />
                    <span>3. Orientação de Preparo dos Sucos Detox:</span>
                  </div>
                  <p className="text-xs text-gray-700 leading-relaxed font-medium">
                    Bater no liquidificador ou diluir em um copo a polpa concentrada em <strong>até 300ml de água ou água de coco</strong>.
                  </p>
                </div>

                {/* 4. Orientação para aquecimento das refeições */}
                <div className="bg-orange-500/5 p-4 rounded-2xl border border-orange-500/20 space-y-1.5">
                  <div className="flex items-center gap-2 font-extrabold text-orange-800 text-xs uppercase tracking-wider">
                    <Flame size={15} className="text-orange-600" />
                    <span>4. Orientação para Aquecimento das Refeições:</span>
                  </div>
                  <p className="text-xs text-gray-700 leading-relaxed font-medium">
                    Micro-ondas de <strong>6 a 8 minutos</strong>.
                  </p>
                </div>

                {/* 5. Orientação para aquecimento das sopas/cremes */}
                <div className="bg-teal-500/5 p-4 rounded-2xl border border-teal-500/20 space-y-1.5">
                  <div className="flex items-center gap-2 font-extrabold text-teal-800 text-xs uppercase tracking-wider">
                    <Utensils size={15} className="text-teal-600" />
                    <span>5. Orientação para Aquecimento das Sopas/Cremes:</span>
                  </div>
                  <p className="text-xs text-gray-700 leading-relaxed font-medium">
                    Micro-ondas <strong>10 minutos</strong> OU remover da embalagem e aquecer diretamente em uma panela com um pouco de água.
                  </p>
                </div>

                {/* 6. O que não consumir durante o detox */}
                <div className="bg-rose-500/5 p-4 rounded-2xl border border-rose-500/20 space-y-1.5">
                  <div className="flex items-center gap-2 font-extrabold text-rose-800 text-xs uppercase tracking-wider">
                    <Ban size={15} className="text-rose-600" />
                    <span>6. O que NÃO consumir durante o Detox:</span>
                  </div>
                  <p className="text-xs text-gray-700 leading-relaxed font-medium">
                    Álcool, industrializados, produtos com glúten, lactose ou açúcar. Idealmente não ingerir nenhum ingrediente de origem animal (carnes, ovos, leite, manteiga etc).
                  </p>
                </div>

                {/* 7. O que posso consumir além dos itens do KIT DETOX? */}
                <div className="bg-green-500/5 p-4 rounded-2xl border border-green-500/20 space-y-1.5">
                  <div className="flex items-center gap-2 font-extrabold text-green-800 text-xs uppercase tracking-wider">
                    <Apple size={15} className="text-green-600" />
                    <span>7. O que posso consumir além dos itens do KIT DETOX?</span>
                  </div>
                  <p className="text-xs text-gray-700 leading-relaxed font-medium">
                    Caso sinta fome você pode adicionar <strong>frutas, verduras e castanhas</strong> entre as refeições.
                  </p>
                </div>

              </div>

              {/* Footer CTA */}
              <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsDetoxModalOpen(false)}
                  className="px-6 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider text-white shadow-md cursor-pointer hover:brightness-110 active:scale-95 transition-all"
                  style={{ backgroundColor: '#4b6757' }}
                >
                  Entendi
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    );
  }
  function unused_old_modal() {
    return (
      <AnimatePresence>
        {isDietsModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDietsModalOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-lg bg-[#ece6db] rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] force-dark-headings text-black"
            >
              <div className="p-6 border-b border-gray-200/50 flex items-center justify-between bg-white/40 font-serif">
                <h2 className="text-xl font-black uppercase tracking-tight flex items-center gap-2" style={{ color: settings.primaryColor || '#000000' }}>
                  <Building2 size={24} />
                  {'CORPORATE & WHOLESALE'}
                </h2>
                <button 
                  onClick={() => setIsDietsModalOpen(false)} 
                  className="p-2 hover:bg-white/50 rounded-full transition-all text-black cursor-pointer"
                >
                  <X size={22} />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto space-y-6">
                <div className="bg-white/50 p-4 rounded-2xl border border-white/40 space-y-2">
                  <p className="text-[11px] font-semibold leading-relaxed text-black/80">
                    💡 This is our dedicated wholesale scheduling and quote portal. Realize wholesale orders directly without retail premiums! Conditions automatically scale by volume.
                  </p>
                  
                  {isReturningB2b && (
                    <div className="flex items-center justify-between bg-[#865d39]/10 p-2.5 rounded-xl border border-[#865d39]/20 text-xs mt-1.5">
                      <span className="font-bold text-[#865d39]">✓ Returning Partner Profile Active</span>
                      <button 
                        type="button" 
                        onClick={() => {
                          localStorage.removeItem('b2b_profile_save');
                          setB2bName('');
                          setB2bResponsibleName('');
                          setB2bPhone('');
                          setB2bAddress('');
                          setIsReturningB2b(false);
                          toast.info('Profile fields cleared.');
                        }}
                        className="text-[10px] font-extrabold text-red-600 bg-white px-2 py-1 rounded-lg border border-red-200 hover:bg-red-50"
                      >
                        Reset Profile
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  {/* Business Name (Nome Fantasia) with autocomplete dropdown */}
                  <div className="space-y-1 relative">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-black flex items-center gap-1.5">
                      <Building2 size={12} /> Nom Fantasie / Business Name *
                    </label>
                    <input 
                      type="text" 
                      placeholder="e.g. Coffee Central or Starbucks L.A."
                      className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-xs outline-none text-black font-semibold shadow-sm focus:border-black transition-colors"
                      value={b2bName}
                      onChange={e => {
                        const val = e.target.value;
                        setB2bName(val);
                        if (val.trim().length >= 2) {
                          const matched = b2bProfiles.filter(p => 
                            (p.name || '').toLowerCase().includes(val.toLowerCase()) || 
                            (p.phone || '').toLowerCase().includes(val.toLowerCase())
                          );
                          setB2bSearchResults(matched);
                          setShowB2bSearchDropdown(matched.length > 0);
                        } else {
                          setShowB2bSearchDropdown(false);
                        }
                      }}
                    />
                    
                    {showB2bSearchDropdown && b2bSearchResults.length > 0 && (
                      <div className="absolute top-[100%] left-0 right-0 z-50 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg max-h-40 overflow-y-auto divide-y divide-gray-100 p-1">
                        <div className="text-[9px] font-bold text-gray-400 uppercase p-1.5 tracking-wider bg-gray-50/50">
                          Recurrent Profiles Found (Click to autofill):
                        </div>
                        {b2bSearchResults.map((profile, i) => (
                          <button
                            key={i}
                            type="button"
                            className="w-full p-2.5 text-left text-xs text-black hover:bg-gray-100 flex flex-col gap-0.5 rounded-lg active:scale-95 transition-all text-black font-medium"
                            onClick={() => {
                              setB2bName(profile.name || '');
                              setB2bResponsibleName(profile.manager || '');
                              setB2bPhone(profile.phone || '');
                              setB2bAddress(profile.address || '');
                              setIsReturningB2b(true);
                              setShowB2bSearchDropdown(false);
                              toast.success(`Autocompleted profile for ${profile.name}!`);
                            }}
                          >
                            <span className="font-bold text-black">{profile.name}</span>
                            <span className="text-[10px] text-gray-500 font-normal">Contact: {profile.manager} • Phone: {profile.phone}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Responsible Person Manager Name */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-black flex items-center gap-1.5">
                      <User size={12} /> Responsible Manager / Contact Name *
                    </label>
                    <input 
                      type="text" 
                      placeholder="e.g. John Smith"
                      className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-xs outline-none text-black font-semibold shadow-sm focus:border-black transition-colors"
                      value={b2bResponsibleName}
                      onChange={e => setB2bResponsibleName(e.target.value)}
                    />
                  </div>

                  {/* Contact Phone */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-black flex items-center gap-1.5">
                      <Phone size={12} /> Contact Tel / Phone *
                    </label>
                    <input 
                      type="tel" 
                      placeholder="e.g. (310) 555-0199"
                      className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-xs outline-none text-black font-semibold shadow-sm focus:border-black transition-colors"
                      value={b2bPhone}
                      onChange={e => setB2bPhone(e.target.value)}
                    />
                  </div>

                  {/* Delivery Address */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-black flex items-center gap-1.5">
                      <MapPin size={12} /> Commercial Delivery Address *
                    </label>
                    <input 
                      type="text" 
                      placeholder="e.g. 520 Broadway, Santa Monica, CA 90401"
                      className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-xs outline-none text-black font-semibold shadow-sm focus:border-black transition-colors"
                      value={b2bAddress}
                      onChange={e => setB2bAddress(e.target.value)}
                    />
                  </div>

                  {/* Delivery Schedule Frequency */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-black block mb-1">
                      🚚 Delivery Plan/Frequency *
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button 
                        type="button" 
                        onClick={() => setB2bFrequency('one-time')}
                        className={`p-3 rounded-xl border text-xs font-bold transition-all text-center flex flex-col items-center justify-center gap-1 ${b2bFrequency === 'one-time' ? 'bg-black text-white border-black shadow-md' : 'bg-white border-gray-300 text-black hover:border-black'}`}
                      >
                        <span>Single Delivery</span>
                        <span className="text-[9px] opacity-75 font-normal">One-time Order / Spot</span>
                      </button>
                      <button 
                        type="button" 
                        onClick={() => setB2bFrequency('weekly')}
                        className={`p-3 rounded-xl border text-xs font-bold transition-all text-center flex flex-col items-center justify-center gap-1 ${b2bFrequency === 'weekly' ? 'bg-black text-white border-black shadow-md' : 'bg-white border-gray-300 text-black hover:border-black'}`}
                      >
                        <span className={b2bFrequency === 'weekly' ? "text-yellow-300" : "text-amber-600"}>★ Weekly Plan</span>
                        <span className="text-[9px] opacity-75 font-normal">Recurring deliveries</span>
                      </button>
                    </div>
                  </div>

                  {/* Delivery Calendar (Data de entrega) */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-black flex items-center gap-1.5">
                      <Calendar size={12} className="text-[#865d39]" /> 
                      Data de Entrega (DD/MM/AAAA) *
                    </label>
                    <BRDatePicker
                      id="b2b-modal-date"
                      outputFormat="iso"
                      placeholder="DD/MM/AAAA"
                      value={b2bDate}
                      onChange={setB2bDate}
                      inputClassName="text-xs font-extrabold text-black"
                    />
                  </div>

                  {/* Quantity section */}
                  <div className="pt-2">
                    <label className="text-[10px] font-extrabold uppercase tracking-widest text-[#865d39] block mb-3 border-b border-[#865d39]/20 pb-1">
                      📦 FROZEN CHEESE BREAD PACKAGES VOLUME (1KG / 2.2LBS PACKAGES)
                    </label>
                    
                    <div className="space-y-3">
                      {/* Item 1 */}
                      <div className="bg-white/70 p-3 rounded-2xl border border-white/30 flex items-center justify-between shadow-sm hover:shadow transition-shadow">
                        <div>
                          <h4 className="font-extrabold text-xs text-black">Cocktail Size Cheese Bread</h4>
                          <p className="text-[10px] text-gray-500 font-semibold">1kg packet • bite-sized, ideal for cafes & catering</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <button 
                            type="button"
                            onClick={() => setPqCoquetel(prev => Math.max(0, prev - 1))}
                            className="w-7 h-7 rounded-full bg-gray-200 hover:bg-gray-300 flex items-center justify-center text-black active:scale-90 transition-all font-extrabold cursor-pointer"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="w-6 text-center text-xs font-black text-black">{pqCoquetel}</span>
                          <button 
                            type="button"
                            onClick={() => setPqCoquetel(prev => prev + 1)}
                            className="w-7 h-7 rounded-full flex items-center justify-center active:scale-90 hover:opacity-90 transition-all font-extrabold cursor-pointer"
                            style={{ backgroundColor: settings.primaryColor || '#865d39', color: getContrastText(settings.primaryColor || '#865d39') }}
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>

                      {/* Item 2 */}
                      <div className="bg-white/70 p-3 rounded-2xl border border-white/30 flex items-center justify-between shadow-sm hover:shadow transition-shadow">
                        <div>
                          <h4 className="font-extrabold text-xs text-black">Medium Size Cheese Bread</h4>
                          <p className="text-[10px] text-gray-500 font-semibold">1kg packet • traditional classic café snack sizing</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <button 
                            type="button"
                            onClick={() => setPqMedio(prev => Math.max(0, prev - 1))}
                            className="w-7 h-7 rounded-full bg-gray-200 hover:bg-gray-300 flex items-center justify-center text-black active:scale-90 transition-all font-extrabold cursor-pointer"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="w-6 text-center text-xs font-black text-black">{pqMedio}</span>
                          <button 
                            type="button"
                            onClick={() => setPqMedio(prev => prev + 1)}
                            className="w-7 h-7 rounded-full flex items-center justify-center active:scale-90 hover:opacity-90 transition-all font-extrabold cursor-pointer"
                            style={{ backgroundColor: settings.primaryColor || '#865d39', color: getContrastText(settings.primaryColor || '#865d39') }}
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>

                      {/* Item 3 */}
                      <div className="bg-white/70 p-3 rounded-2xl border border-white/30 flex items-center justify-between shadow-sm hover:shadow transition-shadow">
                        <div>
                          <h4 className="font-extrabold text-xs text-black">Large Premium Cheese Bread</h4>
                          <p className="text-[10px] text-gray-500 font-semibold">1kg packet • gourmet display-counter large size</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <button 
                            type="button"
                            onClick={() => setPqPremium(prev => Math.max(0, prev - 1))}
                            className="w-7 h-7 rounded-full bg-gray-200 hover:bg-gray-300 flex items-center justify-center text-black active:scale-90 transition-all font-extrabold cursor-pointer"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="w-6 text-center text-xs font-black text-black">{pqPremium}</span>
                          <button 
                            type="button"
                            onClick={() => setPqPremium(prev => prev + 1)}
                            className="w-7 h-7 rounded-full flex items-center justify-center active:scale-90 hover:opacity-90 transition-all font-extrabold cursor-pointer"
                            style={{ backgroundColor: settings.primaryColor || '#865d39', color: getContrastText(settings.primaryColor || '#865d39') }}
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Observation box */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-black">Custom Notes / Route Details</label>
                    <textarea 
                      placeholder="Enter details on delivery access, loading dock, recurring schedulings or special B2B requests"
                      rows={2.5}
                      className="w-full p-2.5 rounded-xl border border-gray-300 bg-white text-xs outline-none text-black font-semibold resize-none"
                      value={b2bObservation}
                      onChange={e => setB2bObservation(e.target.value)}
                    />
                  </div>
                </div>

                {/* Submission Options (Whats Only) */}
                <div className="pt-4 border-t border-gray-200/50 space-y-3">
                  <div className="text-[10px] font-extrabold text-center text-gray-500 uppercase tracking-widest">
                    Enviar Solicitação de Orçamento no Atacado:
                  </div>
                  
                  <div className="w-full">
                    <button
                      type="button"
                      onClick={() => {
                        // Submit via WhatsApp
                        if (!b2bName.trim() || !b2bResponsibleName.trim() || !b2bPhone.trim() || !b2bAddress.trim() || !b2bDate) {
                           toast.error('Please complete all fields with an asterisk (*).');
                           return;
                        }
                        if (pqCoquetel === 0 && pqMedio === 0 && pqPremium === 0) {
                           toast.error('Select at least one package size quantity.');
                           return;
                        }
                        
                        // Construct state map and trigger submitting method
                        const formattedDateForDb = (() => {
                          if (b2bDate.includes('-')) {
                            const [year, month, day] = b2bDate.split('-');
                            return `${day}/${month}/${year}`;
                          }
                          return b2bDate;
                        })();

                        const orderItems = [];
                        if (pqCoquetel > 0) orderItems.push({ title: 'Cocktail Frozen Cheese Bread (1kg package)', quantity: pqCoquetel, price: 0, priceType: 'consult' as const });
                        if (pqMedio > 0) orderItems.push({ title: 'Medium Frozen Cheese Bread (1kg package)', quantity: pqMedio, price: 0, priceType: 'consult' as const });
                        if (pqPremium > 0) orderItems.push({ title: 'Large Premium Frozen Cheese Bread (1kg package)', quantity: pqPremium, price: 0, priceType: 'consult' as const });

                        const b2bOrderDataObj = {
                          customerName: b2bName,
                          phone: b2bPhone,
                          address: b2bAddress,
                          pickupDate: formattedDateForDb,
                          birthday: '',
                          observation: b2bObservation,
                          email: '',
                          items: orderItems,
                          total: 0,
                          createdAt: serverTimestamp(),
                          orderLanguage: 'pt',
                          isB2B: true,
                          isPJ: true,
                          b2bManagerName: b2bResponsibleName,
                          b2bFrequency: b2bFrequency,
                          b2bCompanyName: b2bName,
                          b2bAddress: b2bAddress
                        };

                        try {
                          addDoc(collection(db, 'pedidos'), b2bOrderDataObj);
                          localStorage.setItem('b2b_profile_save', JSON.stringify({
                            name: b2bName,
                            manager: b2bResponsibleName,
                            phone: b2bPhone,
                            address: b2bAddress
                          }));
                          setIsReturningB2b(true);

                          // Build message
                          let msg = `*B2B CORPORATE ORDER & QUOTATION*\n`;
                          msg += `----------------------------------------\n`;
                          msg += `*Company:* ${b2bName}\n`;
                          msg += `*Manager:* ${b2bResponsibleName}\n`;
                          msg += `*Phone:* ${b2bPhone}\n`;
                          msg += `*Address:* ${b2bAddress}\n`;
                          msg += `*Frequency:* ${b2bFrequency === 'weekly' ? 'Weekly Recurring Plan' : 'One-Time Delivery Order'}\n`;
                          msg += `*Delivery Date:* ${formattedDateForDb}\n\n`;
                          msg += `*Wholesale items requested:*\n`;
                          if (pqCoquetel > 0) msg += `- Cocktail Frozen Cheese Bread: ${pqCoquetel} package(s) (1kg / 2.2lbs)\n`;
                          if (pqMedio > 0) msg += `- Medium Frozen Cheese Bread: ${pqMedio} package(s) (1kg / 2.2lbs)\n`;
                          if (pqPremium > 0) msg += `- Large Premium Frozen Cheese Bread: ${pqPremium} package(s) (1kg / 2.2lbs)\n`;
                          if (b2bObservation) msg += `\n*Notes/Specs:* ${b2bObservation}\n`;
                          msg += `----------------------------------------\n`;
                          msg += `Hello! We would like to request B2B wholesale pricing and delivery scheduling. Thank you!`;

                          const cleanPhone = getCleanWhatsAppPhone(settings.whatsappNumber || '');
                          const sendUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
                          
                          toast.success('B2B Quote recorded! Redirecting to WhatsApp...');
                          setIsDietsModalOpen(false);

                          try {
                            window.open(sendUrl, '_blank', 'noopener,noreferrer');
                          } catch (e) {
                            console.log('Popup blocked:', e);
                          }
                        } catch (err) {
                          console.error(err);
                          toast.error('Error recording order.');
                        }
                      }}
                      className="w-full py-4 px-4 rounded-xl font-bold text-sm tracking-wider uppercase text-white bg-green-600 hover:bg-green-700 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-md border-0"
                    >
                      <MessageCircle size={18} /> Enviar por WhatsApp
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    );
  }
}
