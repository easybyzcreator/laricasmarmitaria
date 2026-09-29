import { WeightComboGroup } from '../types';

export const initialWeightCombos: WeightComboGroup[] = [
  {
    id: 'combo-peso-250g',
    weight: '250g',
    title: 'Combos 250g',
    description: 'Porções leves e balanceadas, ideais para o dia a dia e manutenção de peso.',
    isActive: true,
    order: 1,
    allowedProductIds: [], // Vazio = todos os pratos liberados
    tiers: [
      {
        id: 'tier-250g-10',
        quantity: 10,
        price: 180,
        unitPrice: 18,
        description: '',
        isActive: true
      },
      {
        id: 'tier-250g-20',
        quantity: 20,
        price: 340,
        unitPrice: 17,
        description: '',
        isActive: true
      }
    ]
  },
  {
    id: 'combo-peso-350g',
    weight: '350g',
    title: 'Combos 350g',
    description: 'Tamanho tradicional, refeição completa e altamente nutritiva.',
    isActive: true,
    order: 2,
    allowedProductIds: [],
    tiers: [
      {
        id: 'tier-350g-10',
        quantity: 10,
        price: 210,
        unitPrice: 21,
        description: '',
        isActive: true
      },
      {
        id: 'tier-350g-20',
        quantity: 20,
        price: 400,
        unitPrice: 20,
        description: '',
        isActive: true
      }
    ]
  },
  {
    id: 'combo-peso-500g',
    weight: '500g',
    title: 'Combos 500g',
    description: 'Porção reforçada de alto rendimento para treinos intensos e atletas.',
    isActive: true,
    order: 3,
    allowedProductIds: [],
    tiers: [
      {
        id: 'tier-500g-10',
        quantity: 10,
        price: 310,
        unitPrice: 31,
        description: '',
        isActive: true
      },
      {
        id: 'tier-500g-20',
        quantity: 20,
        price: 600,
        unitPrice: 30,
        description: '',
        isActive: true
      }
    ]
  }
];
