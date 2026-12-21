"""Build a fictional Harborline example from scratch, using no Home Assistant export."""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def eid(domain, name):return f'{domain}.harborline_example_{name}'
def card(name, **c):return {'type':f'custom:{name}',**c}
def grid(n='full'):return {'columns':n,'rows':'auto'}
def place(c,n='full',screen=None):
    return c|{'grid_options':grid(n)}|({'visibility':[{'condition':'screen','media_query':screen}]} if screen else {})
def mobile(c,n='full'):return place(c,n,'(max-width: 700px)')
def wide(c,n='full'):return place(c,n,'(min-width: 701px)')
def section(*cards):return {'type':'grid','cards':cards}
def page(name, *sections):return {'title':name,'path':name.lower(),'theme':'Harborline','type':'sections','max_columns':3,'sections':sections}
def heading(name,**options):return place(card('harborline-page',title=name.title(),presentation=name,**options))
station=eid('sensor','station_precipitation_rate')
weather=eid('weather','forecast')
alerts=eid('sensor','alert_feed')
alarm=eid('alarm_control_panel','panel')
contact=eid('binary_sensor','sample_contact')
entry={'doors':[{'entity':contact,'name':'Demo contact'}]}
station_config={'station_entity':station}
w={'entity':weather,'nws':alerts,**station_config}
binding={
 'observations':card('harborline-weather-feature',presentation='local',**w),
 'wind':card('harborline-weather-trend',presentation='wind',**station_config),
 'washer':card('harborline-appliance-cycle-card',kind='washer',title='Demo washer',icon='mdi:washing-machine',
      entity=eid('sensor','washer'),phase_entity=eid('sensor','washer_phase'),program_entity=eid('sensor','washer_program')),
}
def paired(k):return [mobile({'$binding':k}),wide({'$binding':k})]
views=[
 page('Home',section(heading('home',sun_entity=eid('sun','daylight')),
    mobile(card('harborline-ui-home-weather-alert-banner',nws=alerts,**station_config)),
    mobile(card('harborline-ui-home-security',title='Security',compact=True,read_only=True,alarm=alarm,groups=entry),6),
    mobile(card('harborline-weather-feature',title='Weather',presentation='glimpse',compact=True,details_path='/lovelace-harborline/weather',**w),6),
    mobile(card('harborline-hockey-feature',presentation='pill',entity=eid('sensor','scoreboard')),6),
    mobile(card('harborline-ui-home-assist',pipeline_id='preferred',start_listening=False),6),
    place(card('harborline-ui-home-calendar',title='Demo calendar',days_to_show=2,entities=[eid('calendar','events')],whole_card_action=True)),
    wide(card('harborline-ui-home-desktop-climate',title='Demo climate',zones=[{'entity':eid('climate','studio'),'label':'Demo zone'}])),
    wide(card('harborline-hockey-feature',presentation='card',title='Demo game',entity=eid('sensor','scoreboard'))))),
 page('Security',section(heading('security',activity=card('harborline-security-timeline',sources=[{'entity':contact,'role':'door','label':'Demo contact'}])),
      place(card('harborline-ui-security-alarm-panel',alarm=alarm,groups=entry,read_only=True)),
      place(card('harborline-ui-security-entry-points',groups=entry,read_only=True)),
      place(card('harborline-security-cameras',title='Optional demo camera',cameras=[eid('camera','optional')])))),
 page('Weather',section(heading('weather',**station_config),*paired('observations'),*paired('wind'),
    place(card('harborline-ui-station-forecast',entity=weather,period='hourly')),
    place(card('harborline-ui-station-forecast',entity=weather,period='daily')),
    place(card('harborline-ui-station-rain',**station_config)),
    place(card('harborline-weather-trend',presentation='sky',**station_config)),
    place(card('harborline-ui-station-history',**station_config)),
    place(card('harborline-ui-station-camera',title='Optional demo station camera',entity=eid('camera','optional'))))),
 page('Appliances',section(heading('appliances'),*paired('washer'),
    place(card('harborline-appliance-cycle-card',kind='dryer',title='Demo dryer',icon='mdi:tumble-dryer',entity=eid('sensor','dryer'),phase_entity=eid('sensor','dryer_phase'))),
    place(card('harborline-appliance-cycle-card',kind='dishwasher',title='Demo dishwasher',icon='mdi:dishwasher',entity=eid('sensor','dishwasher'),phase_entity=eid('sensor','dishwasher_phase'))),
    {'type':'history-graph','title':'Demo temperature history','entities':[eid('sensor','cold_storage_temperature')],'hours_to_show':12})),
]
if __name__=='__main__':
 p=ROOT/'dashboards/harborline.example.json'
 p.write_text(json.dumps({'bindings':binding,'dashboard':{'title':'Harborline demonstration','views':views}},ensure_ascii=False,indent=2)+'\n')
