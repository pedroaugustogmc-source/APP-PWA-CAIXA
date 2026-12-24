-- Notificações do financeiro (pedido do Pedro, 23/12/2026): avisar no dia de
-- PAGAR e no dia de RECEBER, mesmo com o app fechado.
--
-- Só acrescenta: nenhuma tabela, coluna ou dado muda. A função diária
-- phoneitz_verificar_notificacoes() ganha o bloco de contas a receber; os
-- blocos que já existiam (contas a pagar e item parado) continuam iguais.
--
-- Contas a pagar: aviso 3 dias antes, no dia e enquanto estiver atrasada (1 por dia).
-- Contas a receber: aviso no dia e enquanto estiver atrasada (1 por dia).
-- Mesmo horário de antes: 9h da manhã (12h UTC), pelo pg_cron já agendado.

create or replace function phoneitz_verificar_notificacoes()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conta record;
  v_receber record;
  v_aparelho record;
  v_chave text;
  v_titulo text;
  v_corpo text;
  v_project_url text := 'https://rurqtctrbzxppeickltz.supabase.co';
  v_service_key text;
begin
  select decrypted_secret into v_service_key
  from vault.decrypted_secrets
  where name = 'service_role_key'
  limit 1;

  if v_service_key is null then
    return;
  end if;

  -- Contas a pagar vencendo em até 3 dias (ou já vencidas), ainda pendentes.
  for v_conta in
    select cp.id, cp.user_id, cp.loja_id, cp.descricao, cp.valor, cp.data_vencimento
    from public.contas_pagar cp
    where cp.status = 'pendente'
      and cp.data_vencimento <= current_date + interval '3 days'
  loop
    v_chave := 'conta_pagar:' || v_conta.id || ':' || current_date;
    v_titulo := case
      when v_conta.data_vencimento < current_date then 'Conta atrasada'
      when v_conta.data_vencimento = current_date then 'Conta vence hoje'
      else 'Conta vence em breve'
    end;
    v_corpo := v_conta.descricao || ' — R$ ' || to_char(v_conta.valor, 'FM999G999G990D00') ||
      ' (vencimento ' || to_char(v_conta.data_vencimento, 'DD/MM') || ')';

    begin
      insert into public.notificacoes_log (user_id, loja_id, tipo, chave_dedupe, titulo, corpo)
      values (v_conta.user_id, v_conta.loja_id, 'conta_pagar', v_chave, v_titulo, v_corpo);
    exception when unique_violation then
      continue;
    end;

    perform net.http_post(
      url := v_project_url || '/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_service_key),
      body := jsonb_build_object('user_id', v_conta.user_id, 'title', v_titulo, 'body', v_corpo, 'url', '/financeiro/pagar')
    );
  end loop;

  -- Contas a receber: no dia do vencimento e enquanto estiver atrasada.
  for v_receber in
    select cr.id, cr.user_id, cr.loja_id, cr.descricao, cr.cliente_nome, cr.valor, cr.data_vencimento
    from public.contas_receber cr
    where cr.status = 'pendente'
      and cr.data_vencimento <= current_date
  loop
    v_chave := 'conta_receber:' || v_receber.id || ':' || current_date;
    v_titulo := case
      when v_receber.data_vencimento < current_date then 'Recebimento atrasado'
      else 'Dia de receber'
    end;
    v_corpo := coalesce(nullif(trim(v_receber.cliente_nome), '') || ': ', '') || v_receber.descricao ||
      ' — R$ ' || to_char(v_receber.valor, 'FM999G999G990D00') ||
      ' (vencimento ' || to_char(v_receber.data_vencimento, 'DD/MM') || ')';

    begin
      insert into public.notificacoes_log (user_id, loja_id, tipo, chave_dedupe, titulo, corpo)
      values (v_receber.user_id, v_receber.loja_id, 'conta_receber', v_chave, v_titulo, v_corpo);
    exception when unique_violation then
      continue;
    end;

    perform net.http_post(
      url := v_project_url || '/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_service_key),
      body := jsonb_build_object('user_id', v_receber.user_id, 'title', v_titulo, 'body', v_corpo, 'url', '/financeiro/receber')
    );
  end loop;

  -- Aparelhos em estoque parados além do prazo configurado na loja.
  for v_aparelho in
    select a.id, a.user_id, a.loja_id, a.nome, a.modelo, a.data_compra, c.dias_estoque_parado_alerta
    from public.aparelhos a
    join public.configuracoes c on c.loja_id = a.loja_id
    where a.status = 'em_estoque'
      and a.data_compra <= current_date - (c.dias_estoque_parado_alerta || ' days')::interval
  loop
    v_chave := 'item_parado:' || v_aparelho.id || ':' || to_char(current_date, 'IYYY-IW');
    v_titulo := 'Item parado em estoque';
    v_corpo := coalesce(v_aparelho.nome, v_aparelho.modelo) || ' está parado há mais de ' ||
      v_aparelho.dias_estoque_parado_alerta || ' dias';

    begin
      insert into public.notificacoes_log (user_id, loja_id, tipo, chave_dedupe, titulo, corpo)
      values (v_aparelho.user_id, v_aparelho.loja_id, 'item_parado', v_chave, v_titulo, v_corpo);
    exception when unique_violation then
      continue;
    end;

    perform net.http_post(
      url := v_project_url || '/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_service_key),
      body := jsonb_build_object('user_id', v_aparelho.user_id, 'title', v_titulo, 'body', v_corpo, 'url', '/estoque')
    );
  end loop;
end;
$$;

revoke all on function phoneitz_verificar_notificacoes() from public;
revoke all on function phoneitz_verificar_notificacoes() from anon, authenticated;
