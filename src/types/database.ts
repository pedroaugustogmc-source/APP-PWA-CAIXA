// Gerado via mcp__Supabase__generate_typescript_types e recortado manualmente
// para as tabelas/funções/enums do PHONEITZ. O projeto Supabase é
// compartilhado com outro app do usuário (gestão de fazenda); as tabelas e
// funções dele não entram aqui.
export interface CustoExtra {
  label: string
  valor: number
}

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      lojas: {
        Row: {
          created_at: string
          id: string
          nome: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      categorias: {
        Row: {
          created_at: string
          id: string
          nome: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      fornecedores: {
        Row: {
          contato: string | null
          created_at: string
          id: string
          nome: string
          observacoes: string | null
          tipo: 'aparelhos' | 'acessorios' | null
          updated_at: string
          user_id: string
        }
        Insert: {
          contato?: string | null
          created_at?: string
          id?: string
          nome: string
          observacoes?: string | null
          tipo?: 'aparelhos' | 'acessorios' | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          contato?: string | null
          created_at?: string
          id?: string
          nome?: string
          observacoes?: string | null
          tipo?: 'aparelhos' | 'acessorios' | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      configuracoes: {
        Row: {
          cashback_pct_padrao: number
          comissao_vendedor_pct_padrao: number
          created_at: string
          dias_estoque_parado_alerta: number
          id: string
          loja_id: string
          margem_alvo_pct: number
          meta_mensal_lucro: number
          meta_semanal_lucro: number
          updated_at: string
          user_id: string
          caixa_inicial: number | null
          caixa_inicial_data: string | null
          divisao_reinvestir_pct: number | null
          divisao_bezerros_pct: number | null
          divisao_pessoal_pct: number | null
          reserva_garantia_por_aparelho: number | null
          reserva_garantia_pct: number | null
          reserva_garantia_desde: string | null
          link_avaliacao_google: string | null
          taxa_capital_anual: number | null
          mei_aberto_em: string | null
          cartao_fecha_dia: number | null
          cartao_vence_dia: number | null
        }
        Insert: {
          cashback_pct_padrao?: number
          comissao_vendedor_pct_padrao?: number
          created_at?: string
          dias_estoque_parado_alerta?: number
          id?: string
          loja_id?: string
          margem_alvo_pct?: number
          meta_mensal_lucro?: number
          meta_semanal_lucro?: number
          updated_at?: string
          user_id?: string
          caixa_inicial?: number | null
          caixa_inicial_data?: string | null
          divisao_reinvestir_pct?: number | null
          divisao_bezerros_pct?: number | null
          divisao_pessoal_pct?: number | null
          reserva_garantia_por_aparelho?: number | null
          reserva_garantia_pct?: number | null
          reserva_garantia_desde?: string | null
          link_avaliacao_google?: string | null
          taxa_capital_anual?: number | null
          mei_aberto_em?: string | null
          cartao_fecha_dia?: number | null
          cartao_vence_dia?: number | null
        }
        Update: {
          cashback_pct_padrao?: number
          comissao_vendedor_pct_padrao?: number
          created_at?: string
          dias_estoque_parado_alerta?: number
          id?: string
          loja_id?: string
          margem_alvo_pct?: number
          meta_mensal_lucro?: number
          meta_semanal_lucro?: number
          updated_at?: string
          user_id?: string
          caixa_inicial?: number | null
          caixa_inicial_data?: string | null
          divisao_reinvestir_pct?: number | null
          divisao_bezerros_pct?: number | null
          divisao_pessoal_pct?: number | null
          reserva_garantia_por_aparelho?: number | null
          reserva_garantia_pct?: number | null
          reserva_garantia_desde?: string | null
          link_avaliacao_google?: string | null
          taxa_capital_anual?: number | null
          mei_aberto_em?: string | null
          cartao_fecha_dia?: number | null
          cartao_vence_dia?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "configuracoes_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      plataformas: {
        Row: {
          created_at: string
          id: string
          nome: string
          taxa_padrao_pct: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          nome: string
          taxa_padrao_pct?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          taxa_padrao_pct?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      aparelhos: {
        Row: {
          bateria_saude: number | null
          capacidade_gb: number | null
          categoria_id: string | null
          condicao: Database["public"]["Enums"]["condicao_aparelho"]
          condicao_antiga: "novo" | "usado"
          cor: string | null
          created_at: string
          custo_compra: number
          custos_extras: CustoExtra[]
          data_compra: string
          data_venda_antiga: string | null
          dias_planejados: number | null
          fornecedor_id: string | null
          id: string
          identificador: string | null
          imei: string | null
          imei2: string | null
          loja_id: string
          modelo: string
          nome: string
          observacoes: string | null
          plataforma_id_antigo: string | null
          preco_sugerido: number | null
          preco_venda_antigo: number | null
          status: Database["public"]["Enums"]["status_aparelho"]
          status_antigo: "em_estoque" | "reservado" | "vendido" | "perdido_danificado"
          taxa_plataforma_pct_antiga: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          bateria_saude?: number | null
          capacidade_gb?: number | null
          categoria_id?: string | null
          condicao?: Database["public"]["Enums"]["condicao_aparelho"]
          condicao_antiga?: "novo" | "usado"
          cor?: string | null
          created_at?: string
          custo_compra?: number
          custos_extras?: CustoExtra[]
          data_compra: string
          data_venda_antiga?: string | null
          dias_planejados?: number | null
          fornecedor_id?: string | null
          id?: string
          identificador?: string | null
          imei?: string | null
          imei2?: string | null
          loja_id?: string
          modelo?: string
          nome: string
          observacoes?: string | null
          plataforma_id_antigo?: string | null
          preco_sugerido?: number | null
          preco_venda_antigo?: number | null
          status?: Database["public"]["Enums"]["status_aparelho"]
          status_antigo?: "em_estoque" | "reservado" | "vendido" | "perdido_danificado"
          taxa_plataforma_pct_antiga?: number | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          bateria_saude?: number | null
          capacidade_gb?: number | null
          categoria_id?: string | null
          condicao?: Database["public"]["Enums"]["condicao_aparelho"]
          condicao_antiga?: "novo" | "usado"
          cor?: string | null
          created_at?: string
          custo_compra?: number
          custos_extras?: CustoExtra[]
          data_compra?: string
          data_venda_antiga?: string | null
          dias_planejados?: number | null
          fornecedor_id?: string | null
          id?: string
          identificador?: string | null
          imei?: string | null
          imei2?: string | null
          loja_id?: string
          modelo?: string
          nome?: string
          observacoes?: string | null
          plataforma_id_antigo?: string | null
          preco_sugerido?: number | null
          preco_venda_antigo?: number | null
          status?: Database["public"]["Enums"]["status_aparelho"]
          status_antigo?: "em_estoque" | "reservado" | "vendido" | "perdido_danificado"
          taxa_plataforma_pct_antiga?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aparelhos_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itens_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itens_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itens_plataforma_id_fkey"
            columns: ["plataforma_id_antigo"]
            isOneToOne: false
            referencedRelation: "plataformas"
            referencedColumns: ["id"]
          },
        ]
      }
      aparelho_eventos: {
        Row: {
          aparelho_id: string
          created_at: string
          id: string
          loja_id: string
          metadata: Json
          motivo: string | null
          status_anterior: Database["public"]["Enums"]["status_aparelho"] | null
          status_novo: Database["public"]["Enums"]["status_aparelho"]
          user_id: string
        }
        Insert: {
          aparelho_id: string
          created_at?: string
          id?: string
          loja_id: string
          metadata?: Json
          motivo?: string | null
          status_anterior?:
            | Database["public"]["Enums"]["status_aparelho"]
            | null
          status_novo: Database["public"]["Enums"]["status_aparelho"]
          user_id?: string
        }
        Update: {
          aparelho_id?: string
          created_at?: string
          id?: string
          loja_id?: string
          metadata?: Json
          motivo?: string | null
          status_anterior?:
            | Database["public"]["Enums"]["status_aparelho"]
            | null
          status_novo?: Database["public"]["Enums"]["status_aparelho"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aparelho_eventos_aparelho_id_fkey"
            columns: ["aparelho_id"]
            isOneToOne: false
            referencedRelation: "aparelhos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aparelho_eventos_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      acessorios: {
        Row: {
          categoria_id: string | null
          created_at: string
          custo_unitario: number
          estoque_minimo: number
          fornecedor_id: string | null
          id: string
          loja_id: string
          nome: string
          observacoes: string | null
          preco_venda: number
          quantidade_estoque: number
          sku: string
          updated_at: string
          user_id: string
        }
        Insert: {
          categoria_id?: string | null
          created_at?: string
          custo_unitario?: number
          estoque_minimo?: number
          fornecedor_id?: string | null
          id?: string
          loja_id?: string
          nome: string
          observacoes?: string | null
          preco_venda?: number
          quantidade_estoque?: number
          sku: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          categoria_id?: string | null
          created_at?: string
          custo_unitario?: number
          estoque_minimo?: number
          fornecedor_id?: string | null
          id?: string
          loja_id?: string
          nome?: string
          observacoes?: string | null
          preco_venda?: number
          quantidade_estoque?: number
          sku?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "acessorios_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acessorios_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acessorios_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      vendas: {
        Row: {
          cliente_contato: string | null
          cliente_id: string | null
          cliente_nome: string | null
          comissao_vendedor_pct: number | null
          comissao_vendedor_valor: number
          created_at: string
          data_venda: string
          id: string
          loja_id: string
          observacoes: string | null
          status: Database["public"]["Enums"]["status_venda"]
          updated_at: string
          user_id: string
          vendedor_user_id: string
        }
        Insert: {
          cliente_contato?: string | null
          cliente_id?: string | null
          cliente_nome?: string | null
          comissao_vendedor_pct?: number | null
          comissao_vendedor_valor?: number
          created_at?: string
          data_venda?: string
          id?: string
          loja_id?: string
          observacoes?: string | null
          status?: Database["public"]["Enums"]["status_venda"]
          updated_at?: string
          user_id?: string
          vendedor_user_id?: string
        }
        Update: {
          cliente_contato?: string | null
          cliente_id?: string | null
          cliente_nome?: string | null
          comissao_vendedor_pct?: number | null
          comissao_vendedor_valor?: number
          created_at?: string
          data_venda?: string
          id?: string
          loja_id?: string
          observacoes?: string | null
          status?: Database["public"]["Enums"]["status_venda"]
          updated_at?: string
          user_id?: string
          vendedor_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendas_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      retiradas: {
        Row: {
          created_at: string
          data: string
          descricao: string | null
          id: string
          loja_id: string
          user_id: string
          valor: number
        }
        Insert: {
          created_at?: string
          data?: string
          descricao?: string | null
          id?: string
          loja_id?: string
          user_id?: string
          valor: number
        }
        Update: {
          created_at?: string
          data?: string
          descricao?: string | null
          id?: string
          loja_id?: string
          user_id?: string
          valor?: number
        }
        Relationships: []
      }
      clientes: {
        Row: {
          contato: string | null
          cpf: string | null
          created_at: string
          email: string | null
          id: string
          loja_id: string
          nome: string
          observacoes: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          contato?: string | null
          cpf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          loja_id?: string
          nome: string
          observacoes?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          contato?: string | null
          cpf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          loja_id?: string
          nome?: string
          observacoes?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clientes_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      loja_membros: {
        Row: {
          aceito_em: string | null
          codigo_convite: string | null
          convidado_em: string
          convidado_por: string | null
          created_at: string
          id: string
          loja_id: string
          papel: Database["public"]["Enums"]["papel_membro"]
          user_id: string | null
        }
        Insert: {
          aceito_em?: string | null
          codigo_convite?: string | null
          convidado_em?: string
          convidado_por?: string | null
          created_at?: string
          id?: string
          loja_id: string
          papel?: Database["public"]["Enums"]["papel_membro"]
          user_id?: string | null
        }
        Update: {
          aceito_em?: string | null
          codigo_convite?: string | null
          convidado_em?: string
          convidado_por?: string | null
          created_at?: string
          id?: string
          loja_id?: string
          papel?: Database["public"]["Enums"]["papel_membro"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loja_membros_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      venda_itens: {
        Row: {
          acessorio_id: string | null
          aparelho_id: string | null
          created_at: string
          custo_unitario_snapshot: number
          id: string
          loja_id: string
          preco_unitario: number
          quantidade: number
          user_id: string
          venda_id: string
        }
        Insert: {
          acessorio_id?: string | null
          aparelho_id?: string | null
          created_at?: string
          custo_unitario_snapshot: number
          id?: string
          loja_id?: string
          preco_unitario: number
          quantidade?: number
          user_id?: string
          venda_id: string
        }
        Update: {
          acessorio_id?: string | null
          aparelho_id?: string | null
          created_at?: string
          custo_unitario_snapshot?: number
          id?: string
          loja_id?: string
          preco_unitario?: number
          quantidade?: number
          user_id?: string
          venda_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venda_itens_acessorio_id_fkey"
            columns: ["acessorio_id"]
            isOneToOne: false
            referencedRelation: "acessorios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venda_itens_aparelho_id_fkey"
            columns: ["aparelho_id"]
            isOneToOne: false
            referencedRelation: "aparelhos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venda_itens_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venda_itens_venda_id_fkey"
            columns: ["venda_id"]
            isOneToOne: false
            referencedRelation: "vendas"
            referencedColumns: ["id"]
          },
        ]
      }
      venda_pagamentos: {
        Row: {
          created_at: string
          forma: Database["public"]["Enums"]["forma_pagamento"]
          id: string
          loja_id: string
          parcelas: number
          taxa_pct: number
          taxa_valor: number
          user_id: string
          valor: number
          venda_id: string
        }
        Insert: {
          created_at?: string
          forma: Database["public"]["Enums"]["forma_pagamento"]
          id?: string
          loja_id?: string
          parcelas?: number
          taxa_pct?: number
          taxa_valor?: number
          user_id?: string
          valor: number
          venda_id: string
        }
        Update: {
          created_at?: string
          forma?: Database["public"]["Enums"]["forma_pagamento"]
          id?: string
          loja_id?: string
          parcelas?: number
          taxa_pct?: number
          taxa_valor?: number
          user_id?: string
          valor?: number
          venda_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venda_pagamentos_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venda_pagamentos_venda_id_fkey"
            columns: ["venda_id"]
            isOneToOne: false
            referencedRelation: "vendas"
            referencedColumns: ["id"]
          },
        ]
      }
      venda_trade_ins: {
        Row: {
          aparelho_recebido_id: string
          created_at: string
          id: string
          loja_id: string
          user_id: string
          valor_avaliacao: number
          venda_id: string
        }
        Insert: {
          aparelho_recebido_id: string
          created_at?: string
          id?: string
          loja_id?: string
          user_id?: string
          valor_avaliacao: number
          venda_id: string
        }
        Update: {
          aparelho_recebido_id?: string
          created_at?: string
          id?: string
          loja_id?: string
          user_id?: string
          valor_avaliacao?: number
          venda_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venda_trade_ins_aparelho_recebido_id_fkey"
            columns: ["aparelho_recebido_id"]
            isOneToOne: false
            referencedRelation: "aparelhos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venda_trade_ins_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venda_trade_ins_venda_id_fkey"
            columns: ["venda_id"]
            isOneToOne: true
            referencedRelation: "vendas"
            referencedColumns: ["id"]
          },
        ]
      }
      depreciacao_modelos: {
        Row: {
          condicao: Database["public"]["Enums"]["condicao_aparelho"]
          created_at: string
          depreciacao_mensal_pct: number
          id: string
          loja_id: string
          modelo: string
          observacoes: string | null
          updated_at: string
          user_id: string
          valor_base: number
          vigente_desde: string
        }
        Insert: {
          condicao: Database["public"]["Enums"]["condicao_aparelho"]
          created_at?: string
          depreciacao_mensal_pct?: number
          id?: string
          loja_id?: string
          modelo: string
          observacoes?: string | null
          updated_at?: string
          user_id?: string
          valor_base: number
          vigente_desde?: string
        }
        Update: {
          condicao?: Database["public"]["Enums"]["condicao_aparelho"]
          created_at?: string
          depreciacao_mensal_pct?: number
          id?: string
          loja_id?: string
          modelo?: string
          observacoes?: string | null
          updated_at?: string
          user_id?: string
          valor_base?: number
          vigente_desde?: string
        }
        Relationships: [
          {
            foreignKeyName: "depreciacao_modelos_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      phoneitz_auditoria: {
        Row: {
          created_at: string
          dados_antes: Json | null
          dados_depois: Json | null
          id: string
          loja_id: string
          operacao: string
          registro_id: string
          tabela: string
          user_id: string
        }
        Insert: {
          created_at?: string
          dados_antes?: Json | null
          dados_depois?: Json | null
          id?: string
          loja_id: string
          operacao: string
          registro_id: string
          tabela: string
          user_id: string
        }
        Update: {
          created_at?: string
          dados_antes?: Json | null
          dados_depois?: Json | null
          id?: string
          loja_id?: string
          operacao?: string
          registro_id?: string
          tabela?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "phoneitz_auditoria_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      contas_pagar: {
        Row: {
          categoria: string | null
          created_at: string
          data_pagamento: string | null
          data_vencimento: string | null
          descricao: string
          fornecedor_id: string | null
          id: string
          loja_id: string
          observacoes: string | null
          recorrente: boolean
          status: Database["public"]["Enums"]["status_conta"]
          updated_at: string
          user_id: string
          valor: number
          serie_id: string | null
          forma_pagamento: string | null
          comprovante_path: string | null
          parcela_grupo: string | null
          parcela_numero: number | null
          parcela_total: number | null
          cobranca_automatica: boolean
          pago_a: string | null
          venda_id: string | null
          caixa_em: string | null
          revisado_em: string | null
        }
        Insert: {
          categoria?: string | null
          created_at?: string
          data_pagamento?: string | null
          data_vencimento: string | null
          descricao: string
          fornecedor_id?: string | null
          id?: string
          loja_id?: string
          observacoes?: string | null
          recorrente?: boolean
          status?: Database["public"]["Enums"]["status_conta"]
          updated_at?: string
          user_id?: string
          valor: number
          serie_id?: string | null
          forma_pagamento?: string | null
          comprovante_path?: string | null
          parcela_grupo?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          cobranca_automatica?: boolean
          pago_a?: string | null
          venda_id?: string | null
          caixa_em?: string | null
          revisado_em?: string | null
        }
        Update: {
          categoria?: string | null
          created_at?: string
          data_pagamento?: string | null
          data_vencimento?: string | null
          descricao?: string
          fornecedor_id?: string | null
          id?: string
          loja_id?: string
          observacoes?: string | null
          recorrente?: boolean
          status?: Database["public"]["Enums"]["status_conta"]
          updated_at?: string
          user_id?: string
          valor?: number
          serie_id?: string | null
          forma_pagamento?: string | null
          comprovante_path?: string | null
          parcela_grupo?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          cobranca_automatica?: boolean
          pago_a?: string | null
          venda_id?: string | null
          caixa_em?: string | null
          revisado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contas_pagar_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contas_pagar_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      orcamentos_gastos: {
        Row: { loja_id: string; categoria: string; valor: number; atualizado_em: string }
        Insert: { loja_id?: string; categoria: string; valor: number; atualizado_em?: string }
        Update: { loja_id?: string; categoria?: string; valor?: number; atualizado_em?: string }
        Relationships: []
      }
      contas_receber: {
        Row: {
          cliente_contato: string | null
          cliente_nome: string | null
          created_at: string
          data_recebimento: string | null
          data_vencimento: string | null
          descricao: string
          id: string
          loja_id: string
          observacoes: string | null
          status: Database["public"]["Enums"]["status_conta"]
          updated_at: string
          user_id: string
          valor: number
          venda_id: string | null
          recorrente: boolean
          serie_id: string | null
          valor_variavel: boolean
          parcela: number | null
          parcelas: number | null
          avisar: string[]
        }
        Insert: {
          cliente_contato?: string | null
          cliente_nome?: string | null
          created_at?: string
          data_recebimento?: string | null
          data_vencimento: string | null
          descricao: string
          id?: string
          loja_id?: string
          observacoes?: string | null
          status?: Database["public"]["Enums"]["status_conta"]
          updated_at?: string
          user_id?: string
          valor: number
          venda_id?: string | null
          recorrente?: boolean
          serie_id?: string | null
          valor_variavel?: boolean
          parcela?: number | null
          parcelas?: number | null
          avisar?: string[]
        }
        Update: {
          cliente_contato?: string | null
          cliente_nome?: string | null
          created_at?: string
          data_recebimento?: string | null
          data_vencimento?: string | null
          descricao?: string
          id?: string
          loja_id?: string
          observacoes?: string | null
          status?: Database["public"]["Enums"]["status_conta"]
          updated_at?: string
          user_id?: string
          valor?: number
          venda_id?: string | null
          recorrente?: boolean
          serie_id?: string | null
          valor_variavel?: boolean
          parcela?: number | null
          parcelas?: number | null
          avisar?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "contas_receber_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contas_receber_venda_id_fkey"
            columns: ["venda_id"]
            isOneToOne: false
            referencedRelation: "vendas"
            referencedColumns: ["id"]
          },
        ]
      }
      cashback_lancamentos: {
        Row: {
          cliente_contato: string
          created_at: string
          id: string
          loja_id: string
          observacoes: string | null
          tipo: Database["public"]["Enums"]["tipo_lancamento_cashback"]
          user_id: string
          valor: number
          venda_id: string | null
        }
        Insert: {
          cliente_contato: string
          created_at?: string
          id?: string
          loja_id?: string
          observacoes?: string | null
          tipo: Database["public"]["Enums"]["tipo_lancamento_cashback"]
          user_id?: string
          valor: number
          venda_id?: string | null
        }
        Update: {
          cliente_contato?: string
          created_at?: string
          id?: string
          loja_id?: string
          observacoes?: string | null
          tipo?: Database["public"]["Enums"]["tipo_lancamento_cashback"]
          user_id?: string
          valor?: number
          venda_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cashback_lancamentos_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cashback_lancamentos_venda_id_fkey"
            columns: ["venda_id"]
            isOneToOne: false
            referencedRelation: "vendas"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth_key: string
          created_at: string
          endpoint: string
          id: string
          loja_id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth_key: string
          created_at?: string
          endpoint: string
          id?: string
          loja_id?: string
          p256dh: string
          user_agent?: string | null
          user_id?: string
        }
        Update: {
          auth_key?: string
          created_at?: string
          endpoint?: string
          id?: string
          loja_id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      avisos_programados: {
        Row: {
          area: "financeiro" | "loja" | "clientes" | "tarefas"
          concluido_em: string | null
          criado_em: string
          detalhe: string | null
          id: string
          loja_id: string
          notificado_para: string | null
          quando: string
          repetir: "nunca" | "diario" | "semanal" | "mensal"
          titulo: string
          user_id: string
        }
        Insert: {
          area?: "financeiro" | "loja" | "clientes" | "tarefas"
          concluido_em?: string | null
          criado_em?: string
          detalhe?: string | null
          id?: string
          loja_id?: string
          notificado_para?: string | null
          quando: string
          repetir?: "nunca" | "diario" | "semanal" | "mensal"
          titulo: string
          user_id?: string
        }
        Update: {
          area?: "financeiro" | "loja" | "clientes" | "tarefas"
          concluido_em?: string | null
          criado_em?: string
          detalhe?: string | null
          id?: string
          loja_id?: string
          notificado_para?: string | null
          quando?: string
          repetir?: "nunca" | "diario" | "semanal" | "mensal"
          titulo?: string
          user_id?: string
        }
        Relationships: []
      }
      notificacoes_log: {
        Row: {
          chave_dedupe: string
          corpo: string
          enviado_em: string
          id: string
          loja_id: string
          tipo: string
          titulo: string
          user_id: string
        }
        Insert: {
          chave_dedupe: string
          corpo: string
          enviado_em?: string
          id?: string
          loja_id: string
          tipo: string
          titulo: string
          user_id: string
        }
        Update: {
          chave_dedupe?: string
          corpo?: string
          enviado_em?: string
          id?: string
          loja_id?: string
          tipo?: string
          titulo?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificacoes_log_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      carteiras_investimento: {
        Row: {
          created_at: string
          id: string
          loja_id: string
          nome: string
          tipo: Database["public"]["Enums"]["tipo_carteira"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          loja_id?: string
          nome: string
          tipo?: Database["public"]["Enums"]["tipo_carteira"]
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          loja_id?: string
          nome?: string
          tipo?: Database["public"]["Enums"]["tipo_carteira"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "carteiras_investimento_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      fontes_renda: {
        Row: {
          created_at: string
          data_fim: string | null
          data_inicio: string
          dia_recebimento: number | null
          frequencia: Database["public"]["Enums"]["frequencia_renda"]
          id: string
          loja_id: string
          moeda: string
          nome: string
          observacoes: string | null
          tipo: Database["public"]["Enums"]["tipo_fonte_renda"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          data_fim?: string | null
          data_inicio: string
          dia_recebimento?: number | null
          frequencia?: Database["public"]["Enums"]["frequencia_renda"]
          id?: string
          loja_id?: string
          moeda?: string
          nome: string
          observacoes?: string | null
          tipo?: Database["public"]["Enums"]["tipo_fonte_renda"]
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          data_fim?: string | null
          data_inicio?: string
          dia_recebimento?: number | null
          frequencia?: Database["public"]["Enums"]["frequencia_renda"]
          id?: string
          loja_id?: string
          moeda?: string
          nome?: string
          observacoes?: string | null
          tipo?: Database["public"]["Enums"]["tipo_fonte_renda"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fontes_renda_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      fontes_renda_valores: {
        Row: {
          created_at: string
          fonte_renda_id: string
          id: string
          loja_id: string
          motivo: string | null
          user_id: string
          valor_bruto_esperado: number
          valor_liquido_esperado: number
          vigente_desde: string
        }
        Insert: {
          created_at?: string
          fonte_renda_id: string
          id?: string
          loja_id?: string
          motivo?: string | null
          user_id?: string
          valor_bruto_esperado: number
          valor_liquido_esperado: number
          vigente_desde: string
        }
        Update: {
          created_at?: string
          fonte_renda_id?: string
          id?: string
          loja_id?: string
          motivo?: string | null
          user_id?: string
          valor_bruto_esperado?: number
          valor_liquido_esperado?: number
          vigente_desde?: string
        }
        Relationships: [
          {
            foreignKeyName: "fontes_renda_valores_fonte_renda_id_fkey"
            columns: ["fonte_renda_id"]
            isOneToOne: false
            referencedRelation: "fontes_renda"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fontes_renda_valores_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      checklists_mesada: {
        Row: {
          created_at: string
          id: string
          loja_id: string
          mes_inicio: string
          nome: string
          user_id: string
          valor_mensal: number
        }
        Insert: {
          created_at?: string
          id?: string
          loja_id?: string
          mes_inicio: string
          nome: string
          user_id?: string
          valor_mensal?: number
        }
        Update: {
          created_at?: string
          id?: string
          loja_id?: string
          mes_inicio?: string
          nome?: string
          user_id?: string
          valor_mensal?: number
        }
        Relationships: [
          {
            foreignKeyName: "checklists_mesada_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_mesada_itens: {
        Row: {
          checklist_id: string
          id: string
          indice: number
          loja_id: string
          recebido: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          checklist_id: string
          id?: string
          indice: number
          loja_id?: string
          recebido?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          checklist_id?: string
          id?: string
          indice?: number
          loja_id?: string
          recebido?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_mesada_itens_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "checklists_mesada"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_mesada_itens_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostico_eventos: {
        Row: {
          created_at: string
          detalhe: Json
          id: string
          loja_id: string
          tipo: string
          user_id: string
        }
        Insert: {
          created_at?: string
          detalhe?: Json
          id?: string
          loja_id?: string
          tipo: string
          user_id?: string
        }
        Update: {
          created_at?: string
          detalhe?: Json
          id?: string
          loja_id?: string
          tipo?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnostico_eventos_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
        // ---- Vitrine (migração 0041): o que o cliente vê. Escrito à mão a partir da migração. ----
      vitrine_modelos: {
        Row: { slug: string; nome: string; linha: string; ordem: number; ativo: boolean }
        Insert: { slug: string; nome: string; linha: string; ordem?: number; ativo?: boolean }
        Update: { slug?: string; nome?: string; linha?: string; ordem?: number; ativo?: boolean }
        Relationships: []
      }
      vitrine_lojas: {
        Row: {
          loja_id: string
          slug: string
          nome_publico: string
          cidade: string | null
          ativa: boolean
          whatsapp: string | null
          mensagem_padrao: string | null
          instagram: string | null
          taxas_bp: (number | null)[]
          garantia_padrao: string | null
          texto_como_comprar: string | null
          texto_garantia_trocas: string | null
          mostrar_vendidos: boolean
          aviso_topo: string | null
          marca_nas_fotos: boolean
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          loja_id: string
          slug: string
          nome_publico: string
          cidade?: string | null
          ativa?: boolean
          whatsapp?: string | null
          mensagem_padrao?: string | null
          instagram?: string | null
          taxas_bp?: (number | null)[]
          garantia_padrao?: string | null
          texto_como_comprar?: string | null
          texto_garantia_trocas?: string | null
          mostrar_vendidos?: boolean
          aviso_topo?: string | null
          marca_nas_fotos?: boolean
        }
        Update: Partial<Database['public']['Tables']['vitrine_lojas']['Insert']>
        Relationships: []
      }
      vitrine_lojas_privado: {
        Row: {
          loja_id: string
          lucro_minimo_centavos: number
          vendedor_nome: string | null
          vendedor_documento: string | null
          vendedor_endereco: string | null
          vendedor_email: string | null
          atualizado_em: string
        }
        Insert: {
          loja_id: string
          lucro_minimo_centavos?: number
          vendedor_nome?: string | null
          vendedor_documento?: string | null
          vendedor_endereco?: string | null
          vendedor_email?: string | null
        }
        Update: Partial<Database['public']['Tables']['vitrine_lojas_privado']['Insert']>
        Relationships: []
      }
      vitrine_aparelhos: {
        Row: {
          id: string
          loja_id: string
          aparelho_id: string
          codigo: string
          slug: string
          modelo_slug: string
          capacidade_gb: number
          cor: string
          condicao: 'seminovo' | 'lacrado'
          estado: 'impecavel' | 'marcas_leves' | 'marcas_visiveis' | null
          detalhe_estado: string | null
          bateria_saude: number | null
          bateria_ciclos: number | null
          pecas: Json
          face_id_ok: boolean | null
          face_id_detalhe: string | null
          versao: 'brasil' | 'importado' | null
          chip: 'fisico_esim' | 'so_esim' | null
          imei_consultado: boolean
          imei_consultado_em: string | null
          foto_caixa_ok: boolean
          acompanha: string[]
          garantia_texto: string | null
          preco_centavos: number | null
          preco_mudou_em: string | null
          preco_anterior_centavos: number | null
          video_caminho: string | null
          video_capa: string | null
          video_miniatura: string | null
          video_largura: number | null
          video_altura: number | null
          video_duracao: number | null
          status: 'rascunho' | 'disponivel' | 'reservado' | 'vendido'
          publicado_em: string | null
          reservado_em: string | null
          reserva_ate: string | null
          vendido_em: string | null
          conferido_em: string | null
          excluido_em: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          aparelho_id: string
          codigo: string
          slug: string
          modelo_slug: string
          capacidade_gb: number
          cor: string
          condicao: 'seminovo' | 'lacrado'
          id?: string
          reserva_ate?: string | null
        }
        Update: Partial<
          Omit<
            Database['public']['Tables']['vitrine_aparelhos']['Row'],
            'id' | 'loja_id' | 'aparelho_id' | 'criado_em' | 'atualizado_em' | 'preco_mudou_em' | 'preco_anterior_centavos'
          >
        >
        Relationships: []
      }
      vitrine_fotos: {
        Row: {
          id: string
          vitrine_aparelho_id: string
          loja_id: string
          ordem: number
          caminho_miniatura: string
          caminho_media: string
          caminho_grande: string
          largura: number
          altura: number
          criado_em: string
        }
        Insert: {
          vitrine_aparelho_id: string
          ordem?: number
          caminho_miniatura: string
          caminho_media: string
          caminho_grande: string
          largura: number
          altura: number
          id?: string
        }
        Update: { ordem?: number }
        Relationships: []
      }
      vitrine_avisos: {
        Row: {
          id: string
          loja_id: string
          modelo_slug: string | null
          linha: string | null
          capacidade_gb: number | null
          nome: string
          whatsapp: string
          observacao: string | null
          criado_em: string
          avisado_em: string | null
        }
        Insert: never
        Update: { avisado_em?: string | null }
        Relationships: []
      }
      vitrine_eventos: {
        Row: {
          id: number
          loja_id: string
          vitrine_aparelho_id: string | null
          tipo: 'visita' | 'whatsapp'
          origem: 'bio' | 'story' | 'whatsapp' | 'direto' | 'outro'
          criado_em: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      vitrine_pendencias: {
        Row: { aparelho_id: string; loja_id: string; nome: string | null; motivo: string; criado_em: string }
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: {
      catalogo_publico: {
        Row: {
          aparelho_id: string
          bateria_saude: number | null
          capacidade_gb: number | null
          condicao: Database["public"]["Enums"]["condicao_aparelho"]
          cor: string | null
          loja_id: string
          loja_nome: string
          modelo: string
          nome: string
          preco_sugerido: number | null
        }
        Relationships: []
      }
      }
    Functions: {
      excluir_categoria: { Args: { p_id: string }; Returns: undefined }
      vitrine_vendedor: {
        Args: { p_slug: string }
        Returns: { vendedor_nome: string | null; vendedor_documento: string | null; vendedor_endereco: string | null; vendedor_email: string | null }[]
      }
      phoneitz_garantir_loja: { Args: never; Returns: string }
      phoneitz_current_loja_id: { Args: never; Returns: string }
      phoneitz_luhn_valido: { Args: { p_numero: string }; Returns: boolean }
      phoneitz_concluir_venda: { Args: { p_venda: Json }; Returns: string }
      phoneitz_cancelar_venda: { Args: { p_venda_id: string }; Returns: undefined }
      phoneitz_devolver_venda: { Args: { p_venda_id: string; p_motivo: string; p_valor: number; p_destino: string }; Returns: undefined }
      phoneitz_somar_custo_aparelho: { Args: { p_aparelho_id: string; p_descricao: string; p_valor: number }; Returns: number }
      phoneitz_resgatar_cashback: {
        Args: { p_cliente_contato: string; p_observacoes?: string; p_valor: number }
        Returns: string
      }
      phoneitz_tem_acesso_loja: { Args: { p_loja_id: string }; Returns: boolean }
      vitrine_ligar: { Args: { p_slug: string; p_nome_publico: string; p_cidade?: string | null }; Returns: string }
      phoneitz_criar_convite_loja: { Args: never; Returns: string }
      phoneitz_aceitar_convite_loja: { Args: { p_codigo: string }; Returns: string }
      phoneitz_segredo_push: { Args: { p_nome: string }; Returns: string }
      phoneitz_verificar_notificacoes: { Args: never; Returns: undefined }
      }
    Enums: {
      condicao_aparelho: "novo" | "seminovo" | "vitrine" | "defeito"
      status_aparelho:
        | "em_estoque"
        | "reservado"
        | "vendido"
        | "devolvido"
        | "baixado"
        | "perdido_danificado"
      forma_pagamento:
        | "dinheiro"
        | "pix"
        | "cartao_debito"
        | "cartao_credito"
        | "boleto"
        | "financiamento"
        | "outro"
      status_venda: "concluida" | "cancelada"
      status_conta: "pendente" | "quitada" | "cancelada"
      tipo_lancamento_cashback: "credito" | "resgate"
      papel_membro: "dono" | "vendedor"
      tipo_carteira: "pessoal" | "previdencia" | "outro"
      frequencia_renda: "semanal" | "quinzenal" | "mensal" | "anual" | "eventual"
      tipo_fonte_renda:
        | "salario"
        | "freelance"
        | "aluguel"
        | "pro_labore"
        | "comissao"
        | "beneficio"
        | "rendimento_extra"
        | "outro"
      }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      condicao_aparelho: ["novo", "seminovo", "vitrine", "defeito"],
      status_aparelho: [
        "em_estoque",
        "reservado",
        "vendido",
        "devolvido",
        "baixado",
        "perdido_danificado",
      ],
      forma_pagamento: [
        "dinheiro",
        "pix",
        "cartao_debito",
        "cartao_credito",
        "boleto",
        "financiamento",
        "outro",
      ],
      status_venda: ["concluida", "cancelada"],
      status_conta: ["pendente", "quitada", "cancelada"],
      tipo_lancamento_cashback: ["credito", "resgate"],
      papel_membro: ["dono", "vendedor"],
      tipo_carteira: ["pessoal", "previdencia", "outro"],
      frequencia_renda: ["semanal", "quinzenal", "mensal", "anual", "eventual"],
      tipo_fonte_renda: [
        "salario",
        "freelance",
        "aluguel",
        "pro_labore",
        "comissao",
        "beneficio",
        "rendimento_extra",
        "outro",
      ],
    }
  },
} as const
